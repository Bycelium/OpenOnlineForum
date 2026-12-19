import { expect, test } from '@playwright/test'

test('the server assigns the demo identity and requires its session for writes', async ({ request, playwright, baseURL }) => {
  const claimedIdentity = { did: 'did:plc:bob', handle: 'bob.example.org' }
  const forumInput = { name: 'Demo forum', createdBy: claimedIdentity }
  const proposalInput = {
    title: 'Demo proposal',
    abstract: 'A short abstract.',
    format: 'talk',
    author: claimedIdentity,
  }
  const signedOut = request
  expect((await signedOut.post('/api/forums', { data: forumInput })).status()).toBe(401)

  const signedIn = await playwright.request.newContext({ baseURL })
  try {
    const session = await signedIn.post('/api/sign-in', { data: claimedIdentity })
    expect(session.status()).toBe(200)
    const alice = { did: 'did:plc:alice', handle: 'alice.example.org' }
    expect(await session.json()).toEqual(alice)

    const creation = await signedIn.post('/api/forums', { data: forumInput })
    expect(creation.status()).toBe(201)
    const forum = await creation.json()
    expect(forum.createdBy).toEqual(alice)

    const proposals = `/api/forums/${forum.id}/proposals`
    expect((await signedOut.post(proposals, { data: proposalInput })).status()).toBe(401)
    const publication = await signedIn.post(proposals, { data: proposalInput })
    expect(publication.status()).toBe(201)
    expect((await publication.json()).author).toEqual(alice)
  } finally {
    await signedIn.dispose()
  }
})
