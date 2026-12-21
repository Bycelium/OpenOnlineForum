import assert from 'node:assert/strict'
import { test } from 'node:test'
import { searchProfiles } from '../../client/profile_search.ts'

test('requests public profiles without credentials and filters untrusted fields', async t => {
  const controller = new AbortController()
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => Response.json({ actors: [
      { handle: 'alice.bsky.social', displayName: 'Alice', avatar: 'https://cdn.bsky.app/img/avatar.jpg' },
      { handle: 'handle.invalid', displayName: 'Invalid' },
      { handle: 'not a handle' },
      { handle: 'bob.example', displayName: 42, avatar: 'https://cdn.bsky.app.evil.example/a' },
      { handle: 'c.example', avatar: 'http://cdn.bsky.app/a' },
      { handle: 'd.example' }, { handle: 'e.example' }, { handle: 'f.example' },
      null,
    ] }))
  assert.deepEqual(await searchProfiles('alice', controller.signal), [
    { handle: 'alice.bsky.social', displayName: 'Alice', avatar: 'https://cdn.bsky.app/img/avatar.jpg' },
    { handle: 'bob.example' }, { handle: 'c.example' }, { handle: 'd.example' }, { handle: 'e.example' },
  ])
  assert.equal(fetchMock.mock.callCount(), 1)
  const [input, options] = fetchMock.mock.calls[0].arguments
  const url = new URL(String(input))
  assert.equal(url.origin + url.pathname, 'https://public.api.bsky.app/xrpc/app.bsky.actor.searchActorsTypeahead')
  assert.equal(url.searchParams.get('q'), 'alice')
  assert.equal(url.searchParams.get('limit'), '5')
  assert.equal(options?.credentials, 'omit')
  assert.equal(options?.referrerPolicy, 'no-referrer')
  assert.equal(options?.signal, controller.signal)
})

test('treats failed and malformed lookups as no suggestions', async t => {
  for (const [name, fetcher] of [
    ['HTTP error', async () => new Response('', { status: 503 })],
    ['invalid JSON', async () => new Response('not json')],
    ['invalid actors', async () => Response.json({ actors: {} })],
    ['network failure', async () => { throw new Error('offline') }],
  ] as const) {
    await t.test(name, async t => {
      t.mock.method(globalThis, 'fetch', fetcher)
      assert.deepEqual(await searchProfiles('alice', new AbortController().signal), [])
    })
  }
})

test('uses thumbnail URLs for standard Bluesky avatars and preserves other CDN paths', async t => {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ actors: [
    { handle: 'alice.example', avatar: 'https://cdn.bsky.app/img/avatar/plain/did:plc:abc/cid@jpeg?size=large' },
    { handle: 'bob.example', avatar: 'https://cdn.bsky.app/img/avatar_thumbnail/plain/did:plc:abc/cid@jpeg' },
    { handle: 'carol.example', avatar: 'https://cdn.bsky.app/img/avatar/plainly/other' },
  ] }))
  assert.deepEqual(await searchProfiles('alice', new AbortController().signal), [
    { handle: 'alice.example', avatar: 'https://cdn.bsky.app/img/avatar_thumbnail/plain/did:plc:abc/cid@jpeg?size=large' },
    { handle: 'bob.example', avatar: 'https://cdn.bsky.app/img/avatar_thumbnail/plain/did:plc:abc/cid@jpeg' },
    { handle: 'carol.example', avatar: 'https://cdn.bsky.app/img/avatar/plainly/other' },
  ])
})
