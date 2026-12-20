import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createInMemoryPersistence } from '../../../../src/adapters/persistence/in_memory/index.ts'

test('the proposal repository requires an existing forum', async () => {
  const { proposals } = createInMemoryPersistence()

  await assert.rejects(proposals.addProposal({
    id: 'proposal',
    forumId: 'missing',
    title: 'Research methods',
    abstract: 'Compare methods.',
    format: 'talk',
    author: { did: 'did:plc:alice', handle: 'alice.example.org' },
    publishedAt: '2026-12-19T09:15:00.000Z',
  }), { message: 'The requested forum could not be opened.' })
})
