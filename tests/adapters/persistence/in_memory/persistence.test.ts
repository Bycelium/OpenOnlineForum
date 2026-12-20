import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createInMemoryPersistence } from '../../../../src/adapters/persistence/in_memory/index.ts'

test('the session repository requires an existing forum', async () => {
  const { sessions } = createInMemoryPersistence()

  await assert.rejects(sessions.addSession({
    id: 'session',
    forumId: 'missing',
    title: 'Research methods',
    abstract: 'Compare methods.',
    estimatedDurationMinutes: 15,
    presentationLanguage: 'English',
    format: 'talk',
    author: { did: 'did:plc:alice', handle: 'alice.example.org' },
    publishedAt: '2026-12-19T09:15:00.000Z',
  }), { message: 'The requested forum could not be opened.' })
})

test('a new session starts unedited and its ID identifies only that session', async () => {
  const { forums, sessions } = createInMemoryPersistence()
  const author = { did: 'did:plc:alice', handle: 'alice.example.org' }
  const forum = await forums.addForum({ id: 'research', name: 'Research Forum', createdBy: author })
  assert.ok(forum.ok)
  const draft = {
    id: 'research-session', forumId: forum.value.id, title: 'Research methods',
    abstract: 'Compare methods.', estimatedDurationMinutes: 15, presentationLanguage: 'English', format: 'talk' as const, author,
    publishedAt: '2026-12-19T09:15:00.000Z',
  }
  const untrusted = { ...draft, editedAt: '2026-12-20T09:15:00.000Z' }

  const saved = await sessions.addSession(untrusted)

  assert.deepEqual(saved, { ...draft, slug: 'research-methods' })
  await assert.rejects(sessions.addSession(draft), /record key/i)
  assert.deepEqual(await sessions.loadSession(draft.forumId, draft.id), saved)
})
