import { expect } from '@playwright/test'
import { demoApiRequest, test } from '../../support/demo_api_request.ts'

test('the server requires authentication and assigns the account and timestamp for published talks', async ({ request, playwright, baseURL }) => {
  const claimedAccount = { did: 'did:plc:bob', handle: 'bob.example.org' }
  const claimedPublicationTime = '2099-01-01T00:00:00.000Z'
  const forumInput = { name: 'Demo forum', createdBy: claimedAccount }
  const sessionInput = {
    title: 'Demo session',
    abstract: 'A short abstract.',
    estimatedDurationMinutes: 15,
    presentationLanguage: 'English',
    format: 'talk',
    author: claimedAccount,
    publishedAt: claimedPublicationTime,
    editedAt: claimedPublicationTime,
  }
  const signedOut = request
  expect((await signedOut.post('/api/sign-in', { data: { account: 'charlie' } })).status()).toBe(400)
  expect(await (await signedOut.get('/api/session')).json()).toBeNull()
  expect((await signedOut.post('/api/forums', { data: forumInput })).status()).toBe(401)

  const signedIn = await demoApiRequest(playwright.request, baseURL)
  try {
    const signIn = await signedIn.post('/api/sign-in', { data: { account: 'alice', ...claimedAccount } })
    expect(signIn.status()).toBe(200)
    const alice = { did: 'did:plc:alice', handle: 'alice.example.org' }
    expect(await signIn.json()).toEqual(alice)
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

    const sessionsPath = `/api/forums/${forum.id}/sessions`
    expect((await signedOut.post(sessionsPath, { data: sessionInput })).status()).toBe(401)
    for (const format of ['poster', 'workshop', 'panel']) {
      const invalid = await signedIn.post(sessionsPath, { data: { ...sessionInput, format } })
      expect(invalid.status()).toBe(400)
    }
    const publication = await signedIn.post(sessionsPath, { data: sessionInput })
    expect(publication.status()).toBe(201)
    const published = await publication.json()
    expect(published.author).toEqual(alice)
    expect(published.format).toBe('talk')
    expect(published.estimatedDurationMinutes).toBe(15)
    expect(published.presentationLanguage).toBe('English')
    expect(published.slug).toBe('demo-session')
    expect(published.publishedAt).not.toBe(claimedPublicationTime)
    expect(published).not.toHaveProperty('editedAt')
    expect(new Date(published.publishedAt).toISOString()).toBe(published.publishedAt)
    const summaries = await signedOut.get(sessionsPath)
    expect(await summaries.json()).toEqual([expect.objectContaining({ id: published.id, slug: published.slug, publishedAt: published.publishedAt })])

    const detail = await signedOut.get(`${sessionsPath}/${published.id}`)
    expect(detail.status()).toBe(200)
    expect(await detail.json()).toMatchObject({ forum: { id: forum.id }, session: published })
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

test('the session API authorizes edits and preserves the public slug', async ({ request, playwright, baseURL }) => {
  const alice = await demoApiRequest(playwright.request, baseURL)
  const bob = await demoApiRequest(playwright.request, baseURL)
  try {
    const aliceSignIn = await alice.post('/api/sign-in', { data: { account: 'alice' } })
    const bobSignIn = await bob.post('/api/sign-in', { data: { account: 'bob' } })
    expect(aliceSignIn.ok()).toBe(true)
    expect(bobSignIn.ok()).toBe(true)
    const { did: aliceDid } = await aliceSignIn.json()
    const { did: bobDid } = await bobSignIn.json()
    const creation = await alice.post('/api/forums', { data: { name: 'Session lifecycle forum' } })
    expect(creation.status()).toBe(201)
    const forum = await creation.json()
    const sessionsPath = `/api/forums/${forum.id}/sessions`
    const original = {
      title: 'Original session', abstract: 'Original abstract.', estimatedDurationMinutes: 15,
      presentationLanguage: 'English', format: 'talk',
    }
    const publication = await alice.post(sessionsPath, { data: original })
    expect(publication.status()).toBe(201)
    const published = await publication.json()
    const sessionPath = `${sessionsPath}/${published.id}`
    const edit = {
      title: 'Revised session', abstract: 'Revised abstract.', estimatedDurationMinutes: 12,
      presentationLanguage: 'English and French',
    }
    const firstRevision = { expectedDid: aliceDid, expectedEditedAt: null }
    const editRequest = { data: { ...edit, ...firstRevision } }

    expect((await request.patch(sessionPath, editRequest)).status()).toBe(401)
    expect((await bob.patch(sessionPath, editRequest)).status()).toBe(409)
    expect((await bob.patch(sessionPath, { data: { ...editRequest.data, expectedDid: bobDid } })).status()).toBe(403)
    expect((await alice.patch(sessionPath, { data: { ...edit, expectedDid: aliceDid } })).status()).toBe(400)
    expect((await alice.patch(sessionPath, { data: { ...edit, expectedEditedAt: null } })).status()).toBe(400)
    expect((await alice.patch(sessionPath, { data: { ...editRequest.data, estimatedDurationMinutes: undefined } })).status()).toBe(400)
    expect((await alice.patch(sessionPath, { data: { ...editRequest.data, presentationLanguage: undefined } })).status()).toBe(400)
    expect((await alice.patch(sessionPath, { ...editRequest, headers: { Origin: 'https://another.example.org' } })).status()).toBe(403)
    const unsupported = await alice.put(sessionPath, editRequest)
    expect(unsupported.status()).toBe(405)
    expect(unsupported.headers().allow).toBe('GET, PATCH')

    const changed = await alice.patch(sessionPath, {
      data: { ...editRequest.data, slug: 'a-different-slug', author: { did: bobDid }, publishedAt: '2099-01-01' },
    })
    expect(changed.status()).toBe(200)
    const updated = await changed.json()
    expect(updated).toEqual({ ...published, ...edit, editedAt: expect.any(String) })
    expect(await (await request.get(sessionPath)).json()).toEqual({ forum, session: updated })
    const summaries = await (await request.get(sessionsPath)).json()
    expect(summaries).toEqual([expect.objectContaining({ id: published.id, title: edit.title })])
    expect(summaries[0]).not.toHaveProperty('editedAt')
    expect(summaries[0]).not.toHaveProperty('estimatedDurationMinutes')
    expect(summaries[0]).not.toHaveProperty('presentationLanguage')

    expect((await alice.patch(sessionPath, editRequest)).status()).toBe(409)
    expect(await (await request.get(sessionPath)).json()).toEqual({ forum, session: updated })
  } finally {
    await Promise.all([alice.dispose(), bob.dispose()])
  }
})
