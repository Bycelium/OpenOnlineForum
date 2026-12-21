import { once } from 'node:events'
import { readdir, readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { build } from 'vite'
import { createHostedHandler } from '../../production/server.ts'
import { createInMemoryPersistence } from '../../src/adapters/persistence/in_memory/index.ts'

const site = new URL('https://pilot.example.test')
const callbackState = 'pilot-authorization-state'
const authorizationUrl = new URL('https://accounts.example.test/authorize')

async function connectToHostedServer(context: BrowserContext, backend: string) {
  await context.route('https://public.api.bsky.app/**', route => {
    const query = new URL(route.request().url()).searchParams.get('q')
    return route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: { actors: query === 'alice' ? [{ handle: 'alice.pilot.example.test', displayName: 'Alice', avatar: 'https://cdn.bsky.app/alice.svg' }] : [] },
    })
  })
  await context.route('https://cdn.bsky.app/**', route => route.fulfill({
    contentType: 'image/svg+xml',
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><circle cx="5" cy="5" r="5"/></svg>',
  }))
  await context.route(`${site.origin}/**`, async route => {
    const request = route.request()
    const url = new URL(request.url())
    const response = await route.fetch({
      url: new URL(url.pathname + url.search, backend).href,
      headers: { ...await request.allHeaders(), host: site.host },
      maxRedirects: 0,
    })
    if (response.status() !== 303) return route.fulfill({ response })

    // Start a new navigation so Chromium routes the response's redirect destination through this fixture.
    const { location, 'content-length': _length, ...headers } = response.headers()
    const destination = new URL(location, site).href.replaceAll('&', '&amp;')
    await route.fulfill({
      status: 200,
      headers,
      contentType: 'text/html',
      body: `<meta http-equiv="refresh" content="0; url=${destination}">`,
    })
  })
}

async function signIn(page: Page, handle: string, method: 'suggestion' | 'manual') {
  const callback = new URL(`/api/auth/callback?state=${callbackState}&code=approved`, site)
  await page.route(authorizationUrl.href, route => route.fulfill({
    contentType: 'text/html',
    body: `<a href="${callback.href.replaceAll('&', '&amp;')}">Approve</a>`,
  }))
  await page.getByLabel('ATProto handle').fill(method === 'suggestion' ? handle.split('.')[0] : handle)
  if (method === 'suggestion') {
    const suggestion = page.getByRole('option', { name: `Alice @${handle}`, exact: true })
    await expect(suggestion).toBeVisible()
    await expect(suggestion.locator('img')).toHaveAttribute('src', 'https://cdn.bsky.app/alice.svg')
    await expect.poll(() => suggestion.locator('img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
    await suggestion.click()
  } else {
    await page.getByRole('button', { name: 'Sign in with ATProto' }).click()
  }
  await page.getByRole('link', { name: 'Approve' }).click()
}

test('two ATproto accounts can create forums and publish talks in the hosted build', async ({ browser, page }, testInfo) => {
  const assetsDirectory = testInfo.outputPath('dist')
  await build({ logLevel: 'silent', build: { outDir: assetsDirectory } })
  const assetPaths = (await readdir(join(assetsDirectory, 'assets')))
    .filter(file => file.endsWith('.js'))
    .map(file => join(assetsDirectory, 'assets', file))
  const clientCode = (await Promise.all(assetPaths.map(path => readFile(path, 'utf8')))).join('\n')

  for (const demoText of ['Demo accounts', 'alice.example.org', 'bob.example.org', '/demo/unsubscribe', 'Subscribe by email']) {
    expect(clientCode.includes(demoText), demoText).toBe(false)
  }

  const alice = { did: 'did:web:alice.pilot.example.test', handle: 'alice.pilot.example.test' }
  const bob = { did: 'did:web:bob.pilot.example.test', handle: 'bob.pilot.example.test' }
  const server = createServer()
  const listening = once(server, 'listening')
  server.listen(0, '127.0.0.1')
  await listening

  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('No address for the hosted application.')
    const backend = `http://127.0.0.1:${address.port}`
    const createForumUrl = new URL('/create-forum', site).href
    const persistence = createInMemoryPersistence()
    server.on('request', await createHostedHandler({
      origin: site.origin,
      assetsDirectory,
      persistence,
      atproto: {
        async begin(handle) {
          const account = [alice, bob].find(account => account.handle === handle)
          if (!account) throw new Error('Unknown test account.')
          return {
            authorizationUrl,
            callbackState,
            async complete(params) {
              expect(params.get('state')).toBe(callbackState)
              expect(params.get('code')).toBe('approved')
              return account
            },
          }
        },
      },
    }))

    await connectToHostedServer(page.context(), backend)
    await page.goto(createForumUrl)
    await expect(page.getByRole('heading', { name: 'Sign in to create a forum' })).toBeVisible()
    await expect(page.getByText('Demo accounts')).toHaveCount(0)
    await signIn(page, alice.handle, 'suggestion')
    await expect(page).toHaveURL(createForumUrl)
    await expect(page.getByRole('button', { name: `Profile for @${alice.handle}` })).toBeVisible()
    expect(await page.context().cookies(site.origin)).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: '__Host-open_online_forum_session', httpOnly: true, secure: true, sameSite: 'Lax' }),
    ]))
    await page.getByLabel('Forum name').fill('Research Credit')
    await page.getByRole('button', { name: 'Create forum', exact: true }).click()
    await page.getByRole('dialog', { name: 'Create this forum?' }).getByRole('button', { name: 'Create forum' }).click()
    await page.getByRole('link', { name: 'Add a session' }).click()

    const title = 'Credit for replication'
    await page.getByLabel('Session title').fill(title)
    await page.getByRole('textbox', { name: 'Abstract' }).fill('Give replication teams credit for their work.')
    await page.getByRole('spinbutton', { name: 'Estimated duration', exact: true }).fill('15')
    await page.getByRole('textbox', { name: 'Presentation language', exact: true }).fill('English')
    await page.getByRole('button', { name: 'Publish session' }).click()
    const publicLink = new URL('/research-credit/credit-for-replication', site).href
    await expect(page).toHaveURL(publicLink)

    const reader = await browser.newPage()
    try {
      await connectToHostedServer(reader.context(), backend)
      await reader.goto(publicLink)
      const talk = reader.getByRole('article', { name: title })
      await expect(talk).toContainText('Give replication teams credit for their work.')
      await expect(talk).toContainText(`@${alice.handle}`)
      await expect(reader.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible()
      await expect(reader.getByRole('button', { name: 'Subscribe by email' })).toHaveCount(0)

      await reader.getByRole('link', { name: 'Add a session' }).click()
      await signIn(reader, bob.handle, 'manual')
      await expect(reader.getByRole('button', { name: `Profile for @${bob.handle}` })).toBeVisible()
      const secondTitle = 'Another perspective on research credit'
      await reader.getByLabel('Session title').fill(secondTitle)
      await reader.getByRole('textbox', { name: 'Abstract' }).fill('Compare recognition across fields.')
      await reader.getByRole('spinbutton', { name: 'Estimated duration', exact: true }).fill('15')
      await reader.getByRole('textbox', { name: 'Presentation language', exact: true }).fill('English')
      await reader.getByRole('button', { name: 'Publish session' }).click()
      await expect(reader).toHaveURL(new URL('/research-credit/another-perspective-on-research-credit', site).href)
      await expect(reader.getByRole('article', { name: secondTitle })).toContainText(`@${bob.handle}`)

      await reader.goto(createForumUrl)
      await reader.getByLabel('Forum name').fill('Research Funding')
      await reader.getByRole('button', { name: 'Create forum', exact: true }).click()
      const confirmation = reader.getByRole('dialog', { name: 'Create this forum?' })
      await confirmation.getByRole('button', { name: 'Create forum' }).click()
      await expect(reader).toHaveURL(new URL('/research-funding', site).href)
      await expect(reader.getByText('Research Funding', { exact: true })).toBeVisible()
      expect(await persistence.forumQueries.findForumByName('Research Funding')).toMatchObject({ createdBy: bob })

      const privacy = await reader.goto(new URL('/privacy/email/notifications', site).href)
      expect(privacy?.status()).toBe(404)
    } finally {
      await reader.close()
    }
  } finally {
    const closed = once(server, 'close')
    server.close()
    await closed
  }
})
