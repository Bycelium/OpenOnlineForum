import { createHmac } from 'node:crypto'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test as base } from '@playwright/test'
import { readHostedConfig } from '../../../production/config.ts'
import { createHostedHandler } from '../../../production/server.ts'
import { createLettermintSender } from '../../../src/adapters/email/lettermint/sender.ts'
import { createLettermintWebhook } from '../../../src/adapters/email/lettermint/webhook.ts'
import { createForumEmailStore } from '../../../src/adapters/persistence/forum_emails/index.ts'
import { createInMemoryPersistence } from '../../../src/adapters/persistence/in_memory/index.ts'
import type { ForumEmailFeedback } from '../../../src/ports/forum_email_delivery.ts'
import { AppViewUnavailable, type Persistence } from '../../../src/ports/persistence.ts'
import { createForum } from '../../../src/use_cases/create_forum/create_forum.ts'
import { createForumEmails } from '../../../src/use_cases/forum_emails/forum_emails.ts'
import { publishTalk } from '../../../src/use_cases/publish_talk/publish_talk.ts'
import { hostedMailTestEnvironment, testHostedMail } from '../../support/hosted_mail.ts'

const publicOrigin = 'https://forums.example.org'
const publicHost = new URL(publicOrigin).host
const repoDid = 'did:plc:ewvi7nxzyoun6zhxrhs64oiz'
const dummyPassword = 'pilot-test-password'
const html = '<!doctype html><title>Hosted forums</title><script type="module" src="/assets/entry-abcd1234.js"></script>'
const script = 'export const entry = true'
const webhookPath = '/api/email/forum/events'
const webhookSecret = 'test-webhook-secret'
const eventTime = Date.parse('2026-12-20T16:00:00Z')
const alice = { did: 'did:web:alice.example.org', handle: 'alice.example.org' }

async function withHosted(assetsDirectory: string, persistence: Persistence, mail: HostedMailFixture, use: (url: string) => Promise<void>) {
  const handler = await createHostedHandler({
    origin: publicOrigin,
    lexiconNamespace: 'org.openonlineforums',
    atproto: { async begin() { throw new Error('Unexpected authentication request') } },
    persistence,
    assetsDirectory,
    now: mail.now,
    mail,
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

interface ProviderDelivery {
  to: string[]
  text: string
  headers: { 'List-Unsubscribe': string }
  providerMessageId: string
}

interface HostedMailFixture {
  emails: ReturnType<typeof createForumEmails>
  webhook: ReturnType<typeof createLettermintWebhook>
  deliveries: ProviderDelivery[]
  now: () => Date
  setTime: (value: string) => void
}

const test = base.extend<{
  hosted: string; directory: string; assetsDirectory: string; feedback: ForumEmailFeedback[];
  seeded: { persistence: ReturnType<typeof createInMemoryPersistence>; forumId: string };
  mail: HostedMailFixture;
}>({
  feedback: async ({}, use) => { await use([]) },
  async seeded({}, use) {
    const persistence = createInMemoryPersistence()
    const result = await createForum(persistence.forums, alice, { name: 'Hosted digest tests' })
    if (!result.ok) throw new Error(result.message)
    await use({ persistence, forumId: result.value.id })
  },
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
  async mail({ feedback, seeded: { persistence } }, use) {
    const store = createForumEmailStore()
    const deliveries: ProviderDelivery[] = []
    let time = Date.parse('2026-12-20T09:00:00Z')
    const now = () => new Date(time)
    const emails = createForumEmails({
      ...persistence, store, origin: publicOrigin, now,
      sender: createLettermintSender({ ...testHostedMail, async fetch(_url, init) {
        const payload = JSON.parse(String(init?.body)) as Omit<ProviderDelivery, 'providerMessageId'>
        const providerMessageId = `fixture-message-${deliveries.length + 1}`
        deliveries.push({ ...payload, providerMessageId })
        return Response.json({ message_id: providerMessageId, status: 'pending' }, { status: 202 })
      } }),
      from: testHostedMail.from, replyTo: testHostedMail.replyTo, postalAddress: testHostedMail.postalAddress,
    })
    const webhook = createLettermintWebhook({
      secret: webhookSecret, now: () => eventTime,
      recordFeedback(event) {
        emails.recordFeedback(event)
        feedback.push(event)
      },
    })
    try {
      await use({ emails, webhook, deliveries, now, setTime: value => { time = Date.parse(value) } })
    } finally {
      store.close()
    }
  },
  async hosted({ assetsDirectory, mail, seeded: { persistence } }, use) {
    await withHosted(assetsDirectory, persistence, mail, use)
  },
})

test('serves only the hosted app shell and public built assets', async ({ hosted, request }) => {
  const headers = { Host: publicHost }
  for (const path of ['/', '/sign-in', '/create-forum', '/field-ecology', '/field-ecology/shared-methods', '/field-ecology/propose', '/privacy/email/notifications']) {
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
  for (const path of ['/.env', '/assets/missing.js', '/assets/private.js', '/assets/entry-abcd1234.js.map']) {
    const response = await request.get(hosted + path, { headers })
    expect(response.status()).toBe(404)
    expect(await response.text()).toBe('Not found')
  }
  for (const path of ['/assets%2Fentry-abcd1234.js', '/bad%zz']) {
    expect((await request.get(hosted + path, { headers })).status()).toBe(400)
  }
  expect((await request.post(hosted + '/', { headers })).status()).toBe(405)
  for (const action of ['unsubscribe', 'rejoin']) {
    const response = await request.get(`${hosted}/email/forum/${action}?token=private`, { headers })
    expect(response.status()).toBe(200)
    expect(response.headers()['referrer-policy']).toBe('no-referrer')
    expect(response.headers()['cache-control']).toBe('no-store')
    expect(await response.text()).toBe(html)
  }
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
    scope: 'atproto repo:org.openonlineforums.bookmark?action=create&action=delete',
    grant_types: ['authorization_code', 'refresh_token'],
    dpop_bound_access_tokens: true,
  })
  const forums = await request.get(hosted + '/api/forums', { headers })
  expect(forums.status()).toBe(200)
  expect(await forums.json()).toEqual([expect.objectContaining({ name: 'Hosted digest tests' })])
  expect((await request.get(hosted + '/api/unknown', { headers })).status()).toBe(404)
  expect((await request.get(hosted + '/oauth-client-metadata.json', { headers: { Host: 'other.example.org' } })).status()).toBe(421)
})

test('returns 503 for public data until the first snapshot is available', async ({ assetsDirectory, mail, request, seeded: { persistence } }) => {
  const unavailable = async () => { throw new AppViewUnavailable() }
  await withHosted(assetsDirectory, {
    ...persistence,
    forumQueries: { listForums: unavailable, findForumByName: unavailable, findForumBySlug: unavailable },
    sessionQueries: { listSessions: unavailable, readSession: unavailable },
  }, mail, async baseUrl => {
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

test('hosted signup uses the trusted client IP rate limit and exposes no demo endpoints', async ({ hosted, request, seeded: { forumId } }) => {
  const signup = `${hosted}/api/forums/${forumId}/subscribe`
  const headers = { Host: publicHost, Origin: publicOrigin, 'X-Forum-Client-IP': '192.0.2.1' }
  for (let index = 0; index < 20; index++) {
    const response = await request.post(signup, { headers, data: { email: 'reader@example.org' } })
    expect(response.status()).toBe(200)
    expect(await response.json()).toEqual(null)
  }
  const limited = await request.post(signup, {
    headers: { ...headers, 'X-Forwarded-For': '192.0.2.2' }, data: { email: 'reader@example.org' },
  })
  expect(limited.status()).toBe(429)
  await expect(request.post(signup, {
    headers: { ...headers, 'X-Forum-Client-IP': '192.0.2.2' }, data: { email: 'reader@example.org' },
  })).resolves.toBeOK()
  expect((await request.get(`${hosted}/api/demo/inbox`, { headers })).status()).toBe(404)
  expect((await request.post(`${hosted}/api/demo/advance-day`, { headers })).status()).toBe(404)
})

test('hosted feedback accepts only a bounded raw signed webhook on its exact POST path', async ({ hosted, request, feedback }) => {
  const endpoint = hosted + webhookPath
  const body = '  {"event":"message.hard_bounced", "id":"event-1", "data":{"message_id":"provider-1"}}\n'
  const headers = signedWebhookHeaders(body)
  expect((await request.post(endpoint, { headers, data: body })).status()).toBe(204)
  expect(feedback).toEqual([{ id: 'event-1', providerMessageId: 'provider-1', kind: 'hard_bounce' }])
  expect((await request.post(endpoint, { headers, data: body.trim() })).status()).toBe(401)
  expect((await request.post(endpoint, { headers, data: 'x'.repeat(70_000) })).status()).toBe(413)
  expect((await request.post(`${endpoint}/other`, { headers, data: body })).status()).toBe(403)
  const get = await request.get(endpoint, { headers })
  expect(get.status()).toBe(405)
  expect(get.headers().allow).toBe('POST')
  expect(feedback).toHaveLength(1)
})

function signedWebhookHeaders(body: string) {
  const timestamp = String(eventTime / 1_000)
  const signature = createHmac('sha256', webhookSecret).update(`${timestamp}.${body}`).digest('hex')
  return {
    Host: publicHost, 'Content-Type': 'application/json',
    'X-Lettermint-Delivery': timestamp, 'X-Lettermint-Signature': `t=${timestamp},v1=${signature}`,
  }
}

test('signed hard bounces suppress an address across forums and one-click stops only its own forum', async ({ hosted, request, seeded, mail }) => {
  const { persistence, forumId } = seeded
  const secondForum = await createForum(persistence.forums, alice, { name: 'Other hosted digest' })
  if (!secondForum.ok) throw new Error(secondForum.message)
  const otherForumId = secondForum.value.id
  const bounced = 'bounced@example.org'
  const optedOut = 'opted-out@example.org'
  const active = 'active@example.org'
  for (const subscription of [
    { forum: forumId, email: bounced }, { forum: otherForumId, email: bounced },
    { forum: forumId, email: optedOut }, { forum: otherForumId, email: optedOut },
    { forum: forumId, email: active },
  ]) {
    await expect(request.post(`${hosted}/api/forums/${subscription.forum}/subscribe`, {
      headers: { Host: publicHost, Origin: publicOrigin }, data: { email: subscription.email },
    })).resolves.toBeOK()
  }

  async function publish(forum: string, title: string) {
    const publication = await publishTalk(persistence, alice, forum, {
      title, abstract: 'A short abstract about forum mail.', estimatedDurationMinutes: 5, presentationLanguage: 'English',
    }, mail.now)
    expect(publication.ok).toBe(true)
  }

  mail.setTime('2026-12-20T10:00:00Z')
  await publish(forumId, 'First hosted session')
  mail.setTime('2026-12-20T16:00:00Z')
  await mail.emails.run()
  expect(mail.deliveries.map(message => message.to[0]).sort()).toEqual([active, bounced, optedOut])

  const bounce = mail.deliveries.find(message => message.to.includes(bounced))!
  const body = JSON.stringify({ event: 'message.hard_bounced', id: 'correlated-bounce', data: { message_id: bounce.providerMessageId } })
  const event = await request.post(hosted + webhookPath, { headers: signedWebhookHeaders(body), data: body })
  expect(event.status()).toBe(204)

  const optOut = mail.deliveries.find(message => message.to.includes(optedOut))!
  const unsubscribeUrl = new URL(optOut.headers['List-Unsubscribe'].slice(1, -1))
  const stopped = await request.post(hosted + unsubscribeUrl.pathname + unsubscribeUrl.search, {
    headers: { Host: publicHost }, form: { 'List-Unsubscribe': 'One-Click' },
  })
  expect(stopped.status()).toBe(200)
  expect(await stopped.json()).toEqual({ forumName: 'Hosted digest tests', unsubscribed: true })

  mail.setTime('2026-12-21T10:00:00Z')
  await publish(forumId, 'Second hosted session')
  await publish(otherForumId, 'First session in the other forum')
  mail.setTime('2026-12-21T16:00:00Z')
  await mail.emails.run()
  expect(mail.deliveries.slice(3)).toEqual(expect.arrayContaining([
    expect.objectContaining({ to: [active], text: expect.stringContaining('Second hosted session') }),
    expect.objectContaining({ to: [optedOut], text: expect.stringContaining('First session in the other forum') }),
  ]))
  expect(mail.deliveries).toHaveLength(5)
})

test('rejects startup when the frontend build is absent', async ({ directory, mail }) => {
  await expect(createHostedHandler({
    origin: publicOrigin,
    lexiconNamespace: 'org.openonlineforums',
    atproto: { async begin() { throw new Error('Unexpected authentication request') } },
    persistence: createInMemoryPersistence(),
    assetsDirectory: directory,
    mail,
  })).rejects.toThrow(/frontend build/)
})

test('requires an HTTPS public origin at handler creation', async ({ assetsDirectory, mail }) => {
  const options = {
    origin: publicOrigin,
    lexiconNamespace: 'org.openonlineforums',
    atproto: { async begin() { throw new Error('Unexpected authentication request') } },
    persistence: createInMemoryPersistence(),
    assetsDirectory,
    mail,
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

test('validates hosted defaults and explicit runtime options', ({ directory }) => {
  const mail = hostedMailTestEnvironment(directory)
  const environment = { ...productionEnvironment(), ...mail }
  const fromEnvironment = readHostedConfig(environment)
  expect(fromEnvironment).toEqual({
    origin: publicOrigin, host: '127.0.0.1', port: 3000,
    appViewPath: './appview.sqlite',
    pds: { service: 'https://pds.example.org', repoDid, password: dummyPassword, lexiconNamespace: 'org.openonlineforums' },
    mail: { ...testHostedMail, databaseFile: mail.MAIL_DATABASE_FILE },
  })

  const configured = readHostedConfig({
    ...environment, HOST: '::1', PORT: '4450', APPVIEW_PATH: '/data/view.sqlite',
  })
  expect(configured.host).toBe('::1')
  expect(configured.port).toBe(4450)
  expect(configured.appViewPath).toBe('/data/view.sqlite')
})

test('fails closed when a hosted setting is missing or malformed', ({ directory }) => {
  const environment = { ...productionEnvironment(), ...hostedMailTestEnvironment(directory) }
  for (const [key, value] of [
    ['ORIGIN', undefined], ['ORIGIN', 'http://forums.example.org'], ['ORIGIN', publicOrigin + ':444'],
    ['ORIGIN', publicOrigin + '/subpath'], ['HOST', 'http://127.0.0.1'], ['PORT', '0'], ['PORT', '80oops'],
    ['PDS_URL', 'http://pds.example.org'], ['PDS_URL', 'https://user:secret@pds.example.org'],
    ['PDS_DID', 'not-a-did'], ['PDS_APP_PASSWORD', undefined], ['PDS_APP_PASSWORD', 'first\nsecond'],
    ['APPVIEW_PATH', ''], ['APPVIEW_PATH', '\0'],
    ['LEXICON_NAMESPACE', undefined], ['LEXICON_NAMESPACE', 'org.example.openonlineforums'],
    ['LEXICON_NAMESPACE', 'single'], ['LEXICON_NAMESPACE', 'x.'.repeat(154) + 'k'],
  ] as const) {
    expect(() => readHostedConfig({ ...environment, [key]: value })).toThrow(/ORIGIN|HOST|PORT|PDS_|LEXICON_NAMESPACE|APPVIEW_PATH/)
  }
})
