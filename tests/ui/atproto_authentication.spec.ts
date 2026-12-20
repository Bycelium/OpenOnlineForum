import { expect } from '@playwright/test'
import { begin, callbackUrl } from '../support/atproto_site.ts'
import { completeAtProvider, test } from './atproto_fixtures.ts'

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
  const sessions = `${origin}/api/forums/${forum.id}/sessions`
  const talk = {
    title: 'A second author', abstract: 'The same forum has a second author.', format: 'talk',
    estimatedDurationMinutes: 15, presentationLanguage: 'English',
  }
  const stalePublication = await page.request.post(sessions, {
    headers: { Origin: origin },
    data: { ...talk, expectedDid: account.did },
  })
  expect(stalePublication.status()).toBe(409)
  const publication = await page.request.post(sessions, {
    headers: { Origin: origin },
    data: { ...talk, expectedDid: alice.did },
  })
  expect(publication.status()).toBe(201)
  expect(await publication.json()).toMatchObject({ author: alice })
  expect(await (await request.get(`${origin}/api/forums?slug=oauth-authored-forum`)).json()).toMatchObject({ createdBy: account })
  expect(await (await request.get(sessions)).json()).toEqual([expect.objectContaining({ author: alice })])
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
