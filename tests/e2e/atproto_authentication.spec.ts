import { expect, type APIRequestContext } from '@playwright/test'
import { callbackUrl, completeAtProvider, test } from './atproto_fixtures.ts'

function begin(request: APIRequestContext, origin: string, handle: string, returnTo: string) {
  return request.post(`${origin}/api/auth/start`, { headers: { Origin: origin }, data: { handle, returnTo } })
}

test('both sign-in methods require same-origin requests and demo sign-in accepts only listed accounts', async ({ playwright, authenticationSite }) => {
  const { origin, starts } = authenticationSite
  const request = await playwright.request.newContext()
  const signIn = `${origin}/api/sign-in`
  try {
    expect((await request.post(signIn, { data: { account: 'alice' } })).status()).toBe(403)

    expect(await (await request.get(`${origin}/api/session`)).json()).toBeNull()
    const unknownAccount = await request.post(signIn, {
      headers: { Origin: origin },
      data: { account: 'did:plc:unlisted', did: 'did:plc:unlisted', handle: 'unlisted.example.org' },
    })
    expect(unknownAccount.status()).toBe(400)
    expect(await (await request.get(`${origin}/api/session`)).json()).toBeNull()
    const untrustedOrigin = await request.post(`${origin}/api/auth/start`, {
      headers: { Origin: 'http://localhost:5174' },
      data: { handle: 'alice.example.org', returnTo: '/' },
    })
    expect(untrustedOrigin.status()).toBe(403)
    expect(starts).toHaveLength(0)
  } finally {
    await request.dispose()
  }
})

test('only the requesting browser can complete ATproto sign-in and publish as the verified account', async ({ page, request, authenticationSite }) => {
  const { origin, completions } = authenticationSite
  await page.goto(`${origin}/create-forum`)
  expect(await (await page.request.get(`${origin}/api/session`)).json()).toBeNull()
  const started = await begin(page.request, origin, 'claimed.example.org', '/create-forum')
  expect(started.ok()).toBe(true)
  const { authorizationUrl } = await started.json()
  const callback = callbackUrl(origin, authorizationUrl)

  const wrongBrowser = await request.get(callback, { maxRedirects: 0 })
  expect(wrongBrowser.status()).toBe(303)
  expect(wrongBrowser.headers().location).toBe('/sign-in?returnTo=%2F&signInError=1')
  expect(await (await request.get(`${origin}/api/session`)).json()).toBeNull()

  const duplicateState = await page.request.get(`${callback}&state=bogus`, { maxRedirects: 0 })
  expect(duplicateState.status()).toBe(303)
  expect(duplicateState.headers().location).toBe('/sign-in?returnTo=%2F&signInError=1')
  expect(completions).toHaveLength(0)

  await completeAtProvider(page, authorizationUrl, callback)
  await expect(page).toHaveURL(`${origin}/create-forum`)
  const account = { did: 'did:plc:authenticated-account', handle: 'verified.example.org' }
  expect(await (await page.request.get(`${origin}/api/session`)).json()).toEqual(account)
  expect(completions).toEqual(['claimed.example.org'])

  const replay = await page.request.get(callback, { maxRedirects: 0 })
  expect(replay.status()).toBe(303)
  expect(completions).toHaveLength(1)
  expect((await begin(page.request, origin, 'different.example.org', '/')).status()).toBe(409)
  const chooseDemoAccount = () => page.request.post(`${origin}/api/sign-in`, {
    headers: { Origin: origin },
    data: { account: 'alice' },
  })
  expect((await chooseDemoAccount()).status()).toBe(409)

  const published = await page.request.post(`${origin}/api/forums`, {
    headers: { Origin: origin },
    data: { name: 'OAuth-authored forum', expectedDid: account.did },
  })
  expect(published.status()).toBe(201)
  const forum = await published.json()
  expect(forum.createdBy).toEqual(account)

  const signOut = await page.request.post(`${origin}/api/sign-out`, {
    headers: { Origin: origin },
    data: { expectedDid: account.did },
  })
  expect(signOut.ok()).toBe(true)
  expect(await (await page.request.get(`${origin}/api/session`)).json()).toBeNull()

  const alice = { did: 'did:plc:alice', handle: 'alice.example.org' }
  expect(await (await chooseDemoAccount()).json()).toEqual(alice)
  expect(await (await page.request.get(`${origin}/api/session`)).json()).toEqual(alice)
  const proposals = `${origin}/api/forums/${forum.id}/proposals`
  const talk = { title: 'A second author', abstract: 'The same forum has a second author.', format: 'talk' }
  const stalePublication = await page.request.post(proposals, {
    headers: { Origin: origin },
    data: { ...talk, expectedDid: account.did },
  })
  expect(stalePublication.status()).toBe(409)
  const publication = await page.request.post(proposals, {
    headers: { Origin: origin },
    data: { ...talk, expectedDid: alice.did },
  })
  expect(publication.status()).toBe(201)
  expect(await publication.json()).toMatchObject({ author: alice })
  expect(await (await request.get(`${origin}/api/forums?slug=oauth-authored-forum`)).json()).toMatchObject({ createdBy: account })
  expect(await (await request.get(proposals)).json()).toEqual([expect.objectContaining({ author: alice })])
})

test('demo sign-in prevents pending ATproto callbacks from taking over the browser', async ({ request, authenticationSite }) => {
  const { origin, completions } = authenticationSite
  const session = `${origin}/api/session`
  const headers = { Origin: origin }
  const alice = { did: 'did:plc:alice', handle: 'alice.example.org' }

  for (const signOutBeforeCallback of [false, true]) {
    const started = await begin(request, origin, 'reader.example.org', '/create-forum')
    expect(started.ok()).toBe(true)
    const { authorizationUrl } = await started.json()
    const selected = await request.post(`${origin}/api/sign-in`, { headers, data: { account: 'alice' } })
    expect(selected.status()).toBe(200)
    expect(await selected.json()).toEqual(alice)
    expect((await begin(request, origin, 'reader.example.org', '/')).status()).toBe(409)

    if (signOutBeforeCallback) {
      await expect(request.post(`${origin}/api/sign-out`, { headers, data: { expectedDid: alice.did } })).resolves.toBeOK()
    }

    const callback = callbackUrl(origin, authorizationUrl)
    for (let visit = 0; visit < 2; visit++) {
      const response = await request.get(callback, { maxRedirects: 0 })
      expect(response.status()).toBe(303)
      expect(await (await request.get(session)).json()).toEqual(signOutBeforeCallback ? null : alice)
      expect(completions).toHaveLength(0)
    }

    if (!signOutBeforeCallback) {
      await expect(request.post(`${origin}/api/sign-out`, { headers, data: { expectedDid: alice.did } })).resolves.toBeOK()
    }
  }
})

test('demo sign-in wins when it completes while an ATproto callback is still running', async ({ request, authenticationSite }) => {
  const { origin, completions, releaseCallback } = authenticationSite
  const started = await begin(request, origin, 'slow.example.org', '/create-forum')
  expect(started.ok()).toBe(true)
  const { authorizationUrl } = await started.json()
  const returning = request.get(callbackUrl(origin, authorizationUrl), { maxRedirects: 0 })
  try {
    await expect.poll(() => completions).toEqual(['slow.example.org'])
    await expect(request.post(`${origin}/api/sign-in`, {
      headers: { Origin: origin },
      data: { account: 'bob' },
    })).resolves.toBeOK()
  } finally {
    releaseCallback()
  }
  expect((await returning).headers().location).toBe('/create-forum?signInError=1')
  expect(await (await request.get(`${origin}/api/session`)).json()).toEqual({ did: 'did:plc:bob', handle: 'bob.example.org' })
})

test('ATproto sign-in can retry after denial and rejects a superseded attempt', async ({ page, authenticationSite }) => {
  const { origin, completions } = authenticationSite
  const authorPage = '/urban-bird-ecology/propose'
  await page.goto(`${origin}${authorPage}`)
  const session = `${origin}/api/session`
  expect(await (await page.request.get(session)).json()).toBeNull()

  const started = await begin(page.request, origin, 'first.example.org', authorPage)
  expect(started.ok()).toBe(true)
  const first = (await started.json()).authorizationUrl

  const restarted = await begin(page.request, origin, 'second.example.org', authorPage)
  expect(restarted.ok()).toBe(true)
  const second = (await restarted.json()).authorizationUrl

  const superseded = await page.request.get(callbackUrl(origin, first), { maxRedirects: 0 })
  expect(superseded.status()).toBe(303)
  expect(completions).toHaveLength(0)
  const declined = await page.request.get(callbackUrl(origin, second, 'error=access_denied&error_description=provider-details'), { maxRedirects: 0 })
  expect(declined.status()).toBe(303)
  expect(declined.headers().location).toBe(`${authorPage}?signInError=1`)
  expect(await (await page.request.get(session)).json()).toBeNull()

  const retried = await begin(page.request, origin, 'second.example.org', '//elsewhere.example.org/')
  expect(retried.ok()).toBe(true)
  const third = (await retried.json()).authorizationUrl
  const completed = await page.request.get(callbackUrl(origin, third), { maxRedirects: 0 })
  expect(completed.status()).toBe(303)
  expect(completed.headers().location).toBe('/')
  expect(await (await page.request.get(session)).json()).toMatchObject({ did: 'did:plc:authenticated-account' })
})
