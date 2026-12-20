import { expect, test as base } from '@playwright/test'
import { begin, callbackUrl, startAuthenticationSite } from '../../support/atproto_site.ts'

type AuthenticationSite = Awaited<ReturnType<typeof startAuthenticationSite>>

const test = base.extend<{ authenticationSite: AuthenticationSite }>({
  async authenticationSite({}, use) {
    const site = await startAuthenticationSite()
    try {
      await use(site)
    } finally {
      await site.close()
    }
  },
})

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
