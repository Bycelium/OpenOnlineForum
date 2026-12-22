import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lookupAuthorProfiles } from '../../client/author_profiles.ts'

test('looks up each author by DID and keeps usable public profile fields', async t => {
  const controller = new AbortController()
  const alice = 'did:plc:alice'
  const bob = 'did:web:bob.example.org'
  const carol = 'did:plc:carol'
  const dave = 'did:plc:dave'
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({ profiles: [
    { did: 'did:plc:another', handle: 'alice.example.org', displayName: 'Another account' },
    { did: alice, handle: 'renamed.example.org', displayName: '  Alice Research  ', avatar: 'https://cdn.bsky.app/img/avatar/plain/did:plc:alice/cid@jpeg' },
    { did: bob, displayName: '  ', avatar: 'https://cdn.bsky.app.evil.example/bob.jpg' },
    { did: carol, displayName: 123, avatar: 'https://cdn.bsky.app/images/carol.jpg' },
    { did: dave, displayName: 'Dave', avatar: 'https://user:password@cdn.bsky.app/dave.jpg' },
    null,
  ] }))

  const profiles = await lookupAuthorProfiles([alice, bob, carol, dave, alice, 'alice.example.org'], controller.signal)
  assert.deepEqual(profiles, new Map([
    [alice, { displayName: 'Alice Research', avatar: 'https://cdn.bsky.app/img/avatar_thumbnail/plain/did:plc:alice/cid@jpeg' }],
    [carol, { avatar: 'https://cdn.bsky.app/images/carol.jpg' }],
    [dave, { displayName: 'Dave' }],
  ]))
  assert.equal(fetchMock.mock.callCount(), 1)
  const [input, options] = fetchMock.mock.calls[0].arguments
  const url = new URL(String(input))
  assert.equal(url.origin + url.pathname, 'https://public.api.bsky.app/xrpc/app.bsky.actor.getProfiles')
  assert.deepEqual(url.searchParams.getAll('actors'), [alice, bob, carol, dave])
  assert.equal(options?.credentials, 'omit')
  assert.equal(options?.referrerPolicy, 'no-referrer')
  assert.equal(options?.signal?.aborted, false)
  controller.abort()
  assert.equal(options?.signal?.aborted, true)
})

test('limits each batch to 25 authors and keeps profiles from successful batches', async t => {
  const dids = Array.from({ length: 53 }, (_, index) => `did:plc:author${index}`)
  const batches: string[][] = []
  t.mock.method(globalThis, 'fetch', async (input: Parameters<typeof fetch>[0]) => {
    const batch = new URL(String(input)).searchParams.getAll('actors')
    batches.push(batch)
    if (batch[0] === dids[0]) return new Response('', { status: 503 })
    if (batch[0] === dids[25]) return new Response('invalid JSON')
    return Response.json({ profiles: [{ did: dids[0], displayName: 'Wrong batch' }, { did: dids[51], displayName: 'Working batch' }] })
  })

  const profiles = await lookupAuthorProfiles(dids, new AbortController().signal)
  assert.deepEqual(batches, [dids.slice(0, 25), dids.slice(25, 50), dids.slice(50)])
  assert.deepEqual(profiles, new Map([[dids[51], { displayName: 'Working batch' }]]))
})

test('a stalled batch times out and allows later batches to finish', async t => {
  const timeout = new AbortController()
  const laterTimeout = new AbortController()
  const dids = Array.from({ length: 26 }, (_, index) => `did:plc:author${index}`)
  const deadlines = [timeout.signal, laterTimeout.signal]
  t.mock.method(AbortSignal, 'timeout', () => deadlines.shift()!)
  const fetchMock = t.mock.method(globalThis, 'fetch', async (
    input: Parameters<typeof fetch>[0], options?: RequestInit,
  ) => {
    if (new URL(String(input)).searchParams.get('actors') === dids[0]) {
      await new Promise((_, reject) => {
        options?.signal?.addEventListener('abort', () => reject(options.signal?.reason), { once: true })
      })
    }
    return Response.json({ profiles: [{ did: dids[25], displayName: 'Available author' }] })
  })

  const lookup = lookupAuthorProfiles(dids, new AbortController().signal)
  assert.equal(deadlines.length, 1)
  assert.equal(fetchMock.mock.callCount(), 1)
  timeout.abort()
  assert.deepEqual(await lookup, new Map([[dids[25], { displayName: 'Available author' }]]))
  assert.equal(fetchMock.mock.callCount(), 2)
})

test('treats invalid responses and network failures as unavailable profiles', async t => {
  for (const [name, fetcher] of [
    ['invalid profile collection', async () => Response.json({ profiles: {} })],
    ['network failure', async () => { throw new Error('offline') }],
  ] as const) {
    await t.test(name, async t => {
      t.mock.method(globalThis, 'fetch', fetcher)
      assert.equal((await lookupAuthorProfiles(['did:plc:alice'], new AbortController().signal)).size, 0)
    })
  }
})

test('skips requests for empty and cancelled lookups', async t => {
  const profiles = { profiles: [{ did: 'did:plc:author0', displayName: 'Cancelled response' }] }
  const controller = new AbortController()
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => {
    controller.abort()
    return Response.json(profiles)
  })

  assert.equal((await lookupAuthorProfiles([], controller.signal)).size, 0)
  assert.equal(fetchMock.mock.callCount(), 0)

  const dids = Array.from({ length: 26 }, (_, index) => `did:plc:author${index}`)
  assert.equal((await lookupAuthorProfiles(dids, controller.signal)).size, 0)
  assert.equal((await lookupAuthorProfiles(dids, controller.signal)).size, 0)
  assert.equal(fetchMock.mock.callCount(), 1)
})
