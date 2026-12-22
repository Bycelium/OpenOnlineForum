import { once } from 'node:events'
import { readdir, readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { expect, test, type BrowserContext, type Page, type Route } from '@playwright/test'
import { build } from 'vite'
import { createHostedHandler } from '../../production/server.ts'
import { createForumEmailStore } from '../../src/adapters/persistence/forum_emails/index.ts'
import { createInMemoryPersistence } from '../../src/adapters/persistence/in_memory/index.ts'
import type { ForumEmailMessage } from '../../src/ports/forum_email_delivery.ts'
import { createForumEmails } from '../../src/use_cases/forum_emails/forum_emails.ts'
import { markInterestLabel, publicInterestNotice, removeInterestLabel } from './walkthrough/find_the_sessions_i_want_to_attend.ts'
import { expectEmailPrivacy, expectSignupCopy, openSubscription } from './walkthrough/subscribe_to_forum_emails.ts'

const site = new URL('https://pilot.example.test')
const callbackState = 'pilot-authorization-state'
const authorProfiles = 'https://public.api.bsky.app/xrpc/app.bsky.actor.getProfiles?**'
const authorizationUrl = new URL('https://accounts.example.test/authorize')

async function connectToHostedServer(context: BrowserContext, backend: string) {
  await context.route('https://public.api.bsky.app/**', route => {
    const query = new URL(route.request().url()).searchParams.get('q')
    return route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      json: { actors: query === 'alice' ? [{ handle: 'alice.pilot.example.test', displayName: 'Alice', avatar: 'https://cdn.bsky.app/alice.svg' }] : [] },
    })
  })
  await context.route(authorProfiles, route => route.fulfill({
    status: 503,
    headers: { 'access-control-allow-origin': '*' },
  }))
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

  for (const demoText of ['Demo accounts', 'alice.example.org', 'bob.example.org', '/demo/unsubscribe', 'Use an example email address', 'for a Lettermint preview.']) {
    expect(clientCode.includes(demoText), demoText).toBe(false)
  }

  const alice = { did: 'did:web:alice.pilot.example.test', handle: 'alice.pilot.example.test' }
  const bob = { did: 'did:web:bob.pilot.example.test', handle: 'bob.pilot.example.test' }
  const server = createServer()
  const store = createForumEmailStore()
  const listening = once(server, 'listening')
  server.listen(0, '127.0.0.1')
  await listening

  try {
    const address = server.address()
    if (!address || typeof address === 'string') throw new Error('No address for the hosted application.')
    const backend = `http://127.0.0.1:${address.port}`
    const createForumUrl = new URL('/create-forum', site).href
    const persistence = createInMemoryPersistence()
    const delivered: ForumEmailMessage[] = []
    let time = Date.parse('2026-12-20T09:00:00Z')
    const now = () => new Date(time++)
    const emails = createForumEmails({
      ...persistence, store, origin: site.origin, now,
      from: 'Open Online Forums <updates@example.org>', replyTo: 'updates@example.org', postalAddress: '100 Test Avenue',
      sender: { async send(message) {
        delivered.push(message)
        return { status: 'accepted', providerMessageId: message.key }
      } },
    })
    server.on('request', await createHostedHandler({
      origin: site.origin,
      lexiconNamespace: 'org.openonlineforums',
      assetsDirectory,
      persistence,
      now,
      mail: { emails, webhook: async () => new Response(null, { status: 401 }) },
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
              return {
                account,
                async bookmarkFetch() { throw new Error('This hosted test uses in-memory persistence.') },
              }
            },
          }
        },
      },
    }))

    await connectToHostedServer(page.context(), backend)
    await page.goto(createForumUrl)
    await expect(page.getByRole('heading', { name: 'Sign in to create a forum' })).toBeVisible()
    await expect(page.getByText(publicInterestNotice, { exact: true })).toBeVisible()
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
      let pendingProfiles: Route | undefined
      await reader.route(authorProfiles, route => { pendingProfiles = route }, { times: 1 })
      await reader.goto(publicLink)
      const talk = reader.getByRole('article', { name: title })
      const authorHandle = `@${alice.handle}`
      await expect(talk).toContainText('Give replication teams credit for their work.')
      await expect(talk.getByText(authorHandle, { exact: true })).toBeVisible()
      await expect.poll(() => pendingProfiles?.request().url()).toBeDefined()
      expect(new URL(pendingProfiles!.request().url()).searchParams.getAll('actors')).toEqual([alice.did])

      await talk.getByRole('link', { name: 'Collapse session' }).click()
      const openTalk = reader.getByRole('link', { name: title, exact: true })
      await expect(openTalk.getByText(authorHandle, { exact: true })).toBeVisible()
      await expect(talk).toHaveCount(0)

      const avatar = `https://cdn.bsky.app/img/avatar/plain/${alice.did}/cid@jpeg`
      await pendingProfiles!.fulfill({
        headers: { 'access-control-allow-origin': '*' },
        json: { profiles: [
          { did: bob.did, handle: alice.handle, displayName: 'Wrong author' },
          { did: alice.did, handle: 'renamed.pilot.example.test', displayName: 'Alice Research', avatar },
        ] },
      })
      const displayName = 'Alice Research'
      await expect(openTalk.getByText(displayName, { exact: true })).toBeVisible()
      await expect(openTalk.getByTitle(authorHandle)).toBeVisible()
      await expect(openTalk).toHaveAccessibleDescription(new RegExp(authorHandle.replaceAll('.', '\\.')))
      const bylineAvatar = openTalk.locator('img')
      await expect(bylineAvatar).toHaveAttribute('src', avatar.replace('/img/avatar/', '/img/avatar_thumbnail/'))
      await expect.poll(() => bylineAvatar.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
      await openTalk.click()
      await expect(talk.getByText(displayName, { exact: true })).toBeVisible()

      const forum = await persistence.forumQueries.findForumByName('Research Credit')
      expect(forum).not.toBeNull()
      const published = await persistence.sessionQueries.listSessions(forum!.id)
      expect(published?.find(session => session.title === title)?.author).toEqual(alice)
      await expect(reader.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible()
      const signup = await openSubscription(reader)
      await expectSignupCopy(signup, 'Research Credit')
      const [privacyTab] = await Promise.all([
        reader.waitForEvent('popup'),
        signup.getByRole('link', { name: 'Privacy information' }).click(),
      ])
      try {
        await expectEmailPrivacy(privacyTab)
      } finally {
        await privacyTab.close()
      }
      await signup.getByRole('textbox', { name: 'Email address' }).fill('reader@example.org')
      await signup.getByRole('button', { name: 'Subscribe', exact: true }).click()
      await expect(reader.getByRole('status')).toHaveText('Email request received for Research Credit. If you need to confirm, check your email.')
      await reader.getByRole('button', { name: 'Close forum updates' }).click()

      const interestWrites: string[] = []
      reader.on('request', request => {
        if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/bookmark')) {
          interestWrites.push(request.url())
        }
      })
      const markInterest = talk.getByRole('button', { name: markInterestLabel, exact: true })
      await expect(markInterest).toHaveAccessibleDescription(publicInterestNotice)
      await expect(talk.getByText(publicInterestNotice, { exact: true })).toBeHidden()
      await markInterest.click()
      await expect(reader.getByText(publicInterestNotice, { exact: true })).toBeVisible()
      const cancel = new URL(`/api/auth/callback?state=${callbackState}&error=access_denied`, site)
      await reader.route(authorizationUrl.href, route => route.fulfill({
        contentType: 'text/html',
        body: `<a href="${cancel.href.replaceAll('&', '&amp;')}">Cancel approval</a>`,
      }), { times: 1 })
      await reader.getByLabel('ATProto handle').fill(bob.handle)
      await reader.getByRole('button', { name: 'Sign in with ATProto' }).click()
      await reader.getByRole('link', { name: 'Cancel approval' }).click()
      await expect(reader.getByText(publicInterestNotice, { exact: true })).toBeVisible()
      expect(interestWrites).toEqual([])
      await signIn(reader, bob.handle, 'manual')
      await expect(reader).toHaveURL(publicLink)
      await expect(talk.getByRole('button', { name: removeInterestLabel, exact: true })).toBeVisible()
      await expect(talk.getByLabel('2 interested', { exact: true })).toBeVisible()
      const matchingName = `  ${authorHandle.toUpperCase()}  `
      await reader.route(authorProfiles, route => route.fulfill({
        headers: { 'access-control-allow-origin': '*' },
        json: { profiles: [{ did: alice.did, displayName: matchingName }] },
      }), { times: 1 })
      await reader.reload()
      const matchingByline = talk.getByTitle(authorHandle, { exact: true })
      await expect(matchingByline.getByText(matchingName.trim(), { exact: true })).toBeVisible()
      await expect(matchingByline.locator('.session-author-handle')).toHaveCount(0)
      const publishedCredit = authorHandle.replaceAll('.', '\\.')
      await expect(talk.getByRole('link', { name: 'Collapse session' }))
        .toHaveAccessibleDescription(new RegExp(`^Talk Published by ${publishedCredit} \\d`))

      const lookupFailure = reader.waitForResponse(response =>
        response.url().startsWith('https://public.api.bsky.app/xrpc/app.bsky.actor.getProfiles?') && response.status() === 503)
      await reader.reload()
      await lookupFailure
      await expect(talk.getByText(authorHandle, { exact: true })).toBeVisible()
      await expect(talk.getByRole('button', { name: removeInterestLabel, exact: true })).toBeVisible()
      expect(interestWrites).toHaveLength(1)
      await reader.getByRole('button', { name: `Profile for @${bob.handle}` }).click()
      await reader.getByRole('button', { name: 'Sign out', exact: true }).click()
      await expect(talk.getByRole('button', { name: markInterestLabel, exact: true })).toBeVisible()
      await expect(talk.getByLabel('2 interested', { exact: true })).toBeVisible()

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
      expect(delivered).toEqual([])
      time = Date.parse('2026-12-20T16:00:00Z')
      await emails.run()
      expect(delivered).toHaveLength(1)
      expect(delivered[0].html).toContain(secondTitle)
      expect(delivered[0].html).not.toContain(title)

      await reader.goto(createForumUrl)
      await reader.getByLabel('Forum name').fill('Research Funding')
      await reader.getByRole('button', { name: 'Create forum', exact: true }).click()
      const confirmation = reader.getByRole('dialog', { name: 'Create this forum?' })
      await confirmation.getByRole('button', { name: 'Create forum' }).click()
      await expect(reader).toHaveURL(new URL('/research-funding', site).href)
      await expect(reader.getByText('Research Funding', { exact: true })).toBeVisible()
      expect(await persistence.forumQueries.findForumByName('Research Funding')).toMatchObject({ createdBy: bob })

      const privacy = await reader.goto(new URL('/privacy/email/notifications', site).href)
      expect(privacy?.status()).toBe(200)
      await expectEmailPrivacy(reader)

      const unsubscribeLink = delivered[0].html.match(/https:[^"<]+\/email\/forum\/unsubscribe\?token=[^"<]+/)?.[0]
      expect(unsubscribeLink).toBeDefined()
      const opened = await reader.goto(unsubscribeLink!)
      expect(opened?.headers()['referrer-policy']).toBe('no-referrer')
      await reader.getByRole('button', { name: 'Unsubscribe', exact: true }).click()
      await expect(reader.getByRole('status')).toHaveText('You are unsubscribed from Research Credit.')

      await reader.goto(new URL('/research-credit', site).href)
      await reader.getByRole('button', { name: 'Notify me by email' }).click()
      await signup.getByRole('textbox', { name: 'Email address' }).fill('reader@example.org')
      await signup.getByRole('button', { name: 'Subscribe', exact: true }).click()
      await expect(reader.getByRole('status')).toHaveText('Email request received for Research Credit. If you need to confirm, check your email.')
      await emails.run()
      const [confirmationMail] = delivered.filter(message => message.kind === 'rejoin')
      const rejoinLink = confirmationMail?.html.match(/https:[^"<]+\/email\/forum\/rejoin\?token=[^"<]+/)?.[0]
      expect(rejoinLink).toBeDefined()
      await reader.goto(rejoinLink!)
      await reader.getByRole('button', { name: 'Confirm rejoin' }).click()
      await expect(reader.getByRole('status')).toHaveText('You are subscribed to Research Credit.')
    } finally {
      await reader.close()
    }
  } finally {
    const closed = once(server, 'close')
    server.close()
    await closed
    store.close()
  }
})
