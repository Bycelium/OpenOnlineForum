import { once } from 'node:events'
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test as base } from '@playwright/test'
import { readHostedConfig } from '../../../production/config.ts'
import { createHostedHandler } from '../../../production/server.ts'
import { createInMemoryPersistence } from '../../../src/adapters/persistence/in_memory/index.ts'
import { AppViewUnavailable, type Persistence } from '../../../src/ports/persistence.ts'

const publicOrigin = 'https://forums.example.org'
const publicHost = new URL(publicOrigin).host
const repoDid = 'did:plc:ewvi7nxzyoun6zhxrhs64oiz'
const dummyPassword = 'pilot-test-password'
const html = '<!doctype html><title>Hosted forums</title><script type="module" src="/assets/entry-abcd1234.js"></script>'
const script = 'export const entry = true'

async function withHosted(assetsDirectory: string, persistence: Persistence, use: (url: string) => Promise<void>) {
  const handler = await createHostedHandler({
    origin: publicOrigin,
    atproto: { async begin() { throw new Error('Unexpected authentication request') } },
    persistence,
    assetsDirectory,
  })
  const server = createServer(handler).listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('Expected a TCP address')
    await use(`http://127.0.0.1:${address.port}`)
  } finally {
    await server[Symbol.asyncDispose]()
  }
}

const test = base.extend<{ hosted: string; directory: string; assetsDirectory: string }>({
  async directory({}, use) {
    const directory = await mkdtemp(join(tmpdir(), 'forum-hosted-test-'))
    try {
      await use(directory)
    } finally {
      await rm(directory, { recursive: true, force: true })
    }
  },
  async assetsDirectory({ directory }, use) {
    const assetsDirectory = join(directory, 'dist')
    await mkdir(join(assetsDirectory, 'assets'), { recursive: true })
    await writeFile(join(assetsDirectory, 'index.html'), html)
    await writeFile(join(assetsDirectory, 'assets', 'entry-abcd1234.js'), script)
    await writeFile(join(assetsDirectory, 'assets', 'entry-abcd1234.js.map'), 'private source map')
    await writeFile(join(directory, 'private.js'), 'private sentinel')
    await symlink(join(directory, 'private.js'), join(assetsDirectory, 'assets', 'private.js'))
    await use(assetsDirectory)
  },
  async hosted({ assetsDirectory }, use) {
    await withHosted(assetsDirectory, createInMemoryPersistence(), use)
  },
})

test('serves only the hosted app shell and public built assets', async ({ hosted, request }) => {
  const headers = { Host: publicHost }
  for (const path of ['/', '/sign-in', '/create-forum', '/field-ecology', '/field-ecology/shared-methods', '/field-ecology/propose']) {
    const response = await request.get(hosted + path, { headers })
    expect(response.status()).toBe(200)
    expect(await response.text()).toBe(html)
    expect(response.headers()['content-type']).toBe('text/html; charset=utf-8')
    expect(response.headers()['cache-control']).toBe('no-cache')
    expect(response.headers()['content-security-policy']).toContain("frame-ancestors 'none'")
    expect(response.headers()['content-security-policy']).toContain("connect-src 'self' https://public.api.bsky.app")
    expect(response.headers()['content-security-policy']).toContain("img-src 'self' data: https://cdn.bsky.app")
    expect(response.headers()['x-content-type-options']).toBe('nosniff')
    expect(response.headers()['strict-transport-security']).toBe('max-age=31536000')
  }
  const asset = await request.get(hosted + '/assets/entry-abcd1234.js', { headers })
  expect(await asset.text()).toBe(script)
  expect(asset.headers()['content-type']).toBe('text/javascript; charset=utf-8')
  expect(asset.headers()['cache-control']).toContain('immutable')
  const head = await request.head(hosted + '/assets/entry-abcd1234.js', { headers })
  expect(head.status()).toBe(200)
  expect(head.headers()['content-length']).toBe(String(Buffer.byteLength(script)))
  expect(await head.text()).toBe('')
  for (const path of ['/.env', '/assets/missing.js', '/assets/private.js', '/assets/entry-abcd1234.js.map', '/privacy/email/notifications']) {
    const response = await request.get(hosted + path, { headers })
    expect(response.status()).toBe(404)
    expect(await response.text()).toBe('Not found')
  }
  for (const path of ['/assets%2Fentry-abcd1234.js', '/bad%zz']) {
    expect((await request.get(hosted + path, { headers })).status()).toBe(400)
  }
  expect((await request.post(hosted + '/', { headers })).status()).toBe(405)
})

test('routes health, public metadata, and API separately from HTML', async ({ hosted, request }) => {
  const headers = { Host: publicHost }
  const health = await request.get(hosted + '/api/healthz')
  expect(health.status()).toBe(200)
  expect(await health.json()).toEqual({ ok: true })
  expect(health.headers()['cache-control']).toBe('no-store')
  expect((await request.post(hosted + '/api/healthz')).status()).toBe(405)

  const metadata = await request.get(hosted + '/oauth-client-metadata.json', { headers })
  expect(metadata.status()).toBe(200)
  expect(await metadata.json()).toMatchObject({
    client_id: publicOrigin + '/oauth-client-metadata.json',
    redirect_uris: [publicOrigin + '/api/auth/callback'],
    scope: 'atproto',
    dpop_bound_access_tokens: true,
  })
  const forums = await request.get(hosted + '/api/forums', { headers })
  expect(forums.status()).toBe(200)
  expect(await forums.json()).toEqual([])
  expect((await request.get(hosted + '/api/unknown', { headers })).status()).toBe(404)
  expect((await request.get(hosted + '/oauth-client-metadata.json', { headers: { Host: 'other.example.org' } })).status()).toBe(421)
})

test('returns 503 for public data until the first snapshot is available', async ({ assetsDirectory, request }) => {
  const persistence = createInMemoryPersistence()
  const unavailable = async () => { throw new AppViewUnavailable() }
  await withHosted(assetsDirectory, {
    ...persistence,
    forumQueries: { listForums: unavailable, findForumByName: unavailable, findForumBySlug: unavailable },
    sessionQueries: { listSessions: unavailable, readSession: unavailable },
  }, async baseUrl => {
    const headers = { Host: publicHost }
    expect((await request.get(baseUrl + '/api/healthz')).status()).toBe(200)
    expect((await request.get(baseUrl + '/', { headers })).status()).toBe(200)
    for (const path of ['/api/forums', '/api/forums?slug=example', '/api/forums?name=example', '/api/forums/forum/sessions', '/api/forums/forum/sessions/talk']) {
      const response = await request.get(baseUrl + path, { headers })
      expect(response.status()).toBe(503)
      expect(await response.json()).toEqual({ message: 'The public forum data is temporarily unavailable. Try again.' })
    }
  })
})

test('rejects startup when the frontend build is absent', async ({ directory }) => {
  await expect(createHostedHandler({
    origin: publicOrigin,
    atproto: { async begin() { throw new Error('Unexpected authentication request') } },
    persistence: createInMemoryPersistence(),
    assetsDirectory: directory,
  })).rejects.toThrow(/frontend build/)
})

test('requires an HTTPS public origin at handler creation', async ({ assetsDirectory }) => {
  const options = {
    origin: publicOrigin,
    atproto: { async begin() { throw new Error('Unexpected authentication request') } },
    persistence: createInMemoryPersistence(),
    assetsDirectory,
  }
  for (const origin of ['http://127.0.0.1:3000', 'https://forums.example.org:444', publicOrigin + '/sign-in']) {
    await expect(createHostedHandler({ ...options, origin })).rejects.toThrow(/HTTPS origin/)
  }
})

function productionEnvironment() {
  return {
    ORIGIN: publicOrigin,
    PDS_URL: 'https://pds.example.org',
    PDS_DID: repoDid,
    PDS_APP_PASSWORD: dummyPassword,
    LEXICON_NAMESPACE: 'org.openonlineforums',
  }
}

test('validates hosted defaults and a file-mounted credential', async ({ directory }) => {
  const fromEnvironment = await readHostedConfig(productionEnvironment())
  expect(fromEnvironment).toEqual({
    origin: publicOrigin, host: '127.0.0.1', port: 3000,
    appViewPath: './appview.sqlite',
    pds: { service: 'https://pds.example.org', repoDid, password: dummyPassword, lexiconNamespace: 'org.openonlineforums' },
  })

  const secretFile = join(directory, 'secret')
  await writeFile(secretFile, dummyPassword + '\n', { mode: 0o600 })
  const fromFile = await readHostedConfig({
    ...productionEnvironment(), HOST: '::1', PORT: '4450', APPVIEW_PATH: '/data/view.sqlite',
    PDS_APP_PASSWORD: undefined, PDS_APP_PASSWORD_FILE: secretFile,
  })
  expect(fromFile.host).toBe('::1')
  expect(fromFile.port).toBe(4450)
  expect(fromFile.appViewPath).toBe('/data/view.sqlite')
  expect(fromFile.pds.password).toBe(dummyPassword)
})

test('fails closed when a hosted setting is missing or malformed', async () => {
  for (const [key, value] of [
    ['ORIGIN', undefined], ['ORIGIN', 'http://forums.example.org'], ['ORIGIN', publicOrigin + ':444'],
    ['ORIGIN', publicOrigin + '/subpath'], ['HOST', 'http://127.0.0.1'], ['PORT', '0'], ['PORT', '80oops'],
    ['PDS_URL', 'http://pds.example.org'], ['PDS_URL', 'https://user:secret@pds.example.org'],
    ['PDS_DID', 'not-a-did'], ['PDS_APP_PASSWORD', undefined], ['PDS_APP_PASSWORD_FILE', '/unused'],
    ['APPVIEW_PATH', ''], ['APPVIEW_PATH', '\0'],
    ['LEXICON_NAMESPACE', undefined], ['LEXICON_NAMESPACE', 'org.example.openonlineforums'],
    ['LEXICON_NAMESPACE', 'single'],
  ] as const) {
    await expect(readHostedConfig({ ...productionEnvironment(), [key]: value })).rejects.toThrow(/ORIGIN|HOST|PORT|PDS_|LEXICON_NAMESPACE|APPVIEW_PATH/)
  }
})
