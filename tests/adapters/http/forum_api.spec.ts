import { expect } from '@playwright/test'
import { demoApiRequest, test } from '../../support/demo_api_request.ts'

test('the server requires authentication and assigns the account and timestamp for published talks', async ({ request, playwright, baseURL }) => {
  const claimedAccount = { did: 'did:plc:bob', handle: 'bob.example.org' }
  const claimedPublicationTime = '2099-01-01T00:00:00.000Z'
  const forumInput = { name: 'Demo forum', createdBy: claimedAccount }
  const proposalInput = {
    title: 'Demo proposal',
    abstract: 'A short abstract.',
    format: 'talk',
    author: claimedAccount,
    publishedAt: claimedPublicationTime,
  }
  const signedOut = request
  expect((await signedOut.post('/api/sign-in', { data: { account: 'charlie' } })).status()).toBe(400)
  expect(await (await signedOut.get('/api/session')).json()).toBeNull()
  expect((await signedOut.post('/api/forums', { data: forumInput })).status()).toBe(401)

  const signedIn = await demoApiRequest(playwright.request, baseURL)
  try {
    const session = await signedIn.post('/api/sign-in', { data: { account: 'alice', ...claimedAccount } })
    expect(session.status()).toBe(200)
    const alice = { did: 'did:plc:alice', handle: 'alice.example.org' }
    expect(await session.json()).toEqual(alice)
    expect((await signedIn.post('/api/sign-in', { data: { account: 'bob' } })).status()).toBe(409)
    expect(await (await signedIn.get('/api/session')).json()).toEqual(alice)

    const creation = await signedIn.post('/api/forums', { data: forumInput })
    expect(creation.status()).toBe(201)
    const forum = await creation.json()
    expect(forum.createdBy).toEqual(alice)
    expect(forum.slug).toBe('demo-forum')

    const publicForum = await signedOut.get('/api/forums', { params: { slug: forum.slug } })
    expect(publicForum.ok()).toBe(true)
    expect(await publicForum.json()).toEqual(forum)
    const existingName = await signedIn.get('/api/forums', { params: { name: '  DEMO   FORUM  ' } })
    expect(existingName.ok()).toBe(true)
    expect(await existingName.json()).toEqual(forum)

    const proposals = `/api/forums/${forum.id}/proposals`
    expect((await signedOut.post(proposals, { data: proposalInput })).status()).toBe(401)
    for (const format of ['poster', 'workshop', 'panel']) {
      const invalid = await signedIn.post(proposals, { data: { ...proposalInput, format } })
      expect(invalid.status()).toBe(400)
    }
    const publication = await signedIn.post(proposals, { data: proposalInput })
    expect(publication.status()).toBe(201)
    const published = await publication.json()
    expect(published.author).toEqual(alice)
    expect(published.format).toBe('talk')
    expect(published.slug).toBe('demo-proposal')
    expect(published.publishedAt).not.toBe(claimedPublicationTime)
    expect(new Date(published.publishedAt).toISOString()).toBe(published.publishedAt)
    const summaries = await signedOut.get(proposals)
    expect(await summaries.json()).toEqual([expect.objectContaining({ id: published.id, slug: published.slug, publishedAt: published.publishedAt })])

    const detail = await signedOut.get(`${proposals}/${published.id}`)
    expect(detail.status()).toBe(200)
    expect(await detail.json()).toMatchObject({ forum: { id: forum.id }, proposal: published })
  } finally {
    await signedIn.dispose()
  }
})

test('signing out expires the session cookie and invalidates its server session', async ({ request }) => {
  expect((await request.post('/api/sign-in', { data: { account: 'alice' } })).ok()).toBe(true)
  const name = 'open_online_forum_session'
  const { cookies } = await request.storageState()
  const token = cookies.find(cookie => cookie.name === name)?.value
  expect(token).toBeTruthy()
  const oldSession = { Cookie: `${name}=${token}` }

  const signOut = await request.post('/api/sign-out')
  expect(signOut.ok()).toBe(true)
  expect(signOut.headers()['set-cookie']).toMatch(/(?:;\s*)(?:Max-Age=0|Expires=[^;]+)(?:;|$)/i)
  expect((await request.storageState()).cookies).not.toContainEqual(expect.objectContaining({ name }))
  expect(await (await request.get('/api/session')).json()).toBeNull()
  expect(await (await request.get('/api/session', { headers: oldSession })).json()).toBeNull()
  expect((await request.post('/api/sign-out')).ok()).toBe(true)

  const forum = { data: { name: 'Signed-out forum' } }
  expect((await request.post('/api/forums', forum)).status()).toBe(401)
  expect((await request.post('/api/forums', { ...forum, headers: oldSession })).status()).toBe(401)
})
