import assert from 'node:assert/strict'
import { createInMemoryForumRepository } from '../../src/adapters/in_memory_forum_repository.ts'
import type { Forum } from '../../src/domain/forum.ts'
import type { Identity } from '../../src/domain/identity.ts'
import { createForum, type CreateForumInput } from '../../src/use_cases/create_forum/create_forum.ts'
import { proposeTalk, type ProposeTalkInput } from '../../src/use_cases/propose_talk/propose_talk.ts'
import { recordingForumNewsletter } from './forum_newsletter.ts'

export const alice = { did: 'did:plc:alice', handle: 'alice.example.org' }
export const bob = { did: 'did:plc:bob', handle: 'bob.example.org' }
export const founder = { did: 'did:plc:founder', handle: 'founder.example.org' }
export const methodsTalk = { title: 'Research methods', abstract: 'Compare methods.' }

export function forumPublicationFixture() {
  const repository = createInMemoryForumRepository()
  const { newsletter, announcements, signups } = recordingForumNewsletter()
  async function givenForum(input: CreateForumInput = { name: 'Research Forum' }, creator: Identity = founder) {
    const creation = await createForum(repository, creator, input)
    assert.ok(creation.ok)
    return creation.value
  }

  async function givenTalk(forum: Forum, input: ProposeTalkInput = methodsTalk, publishedAt?: string) {
    const now = publishedAt ? () => new Date(publishedAt) : undefined
    const publication = await proposeTalk(repository, newsletter, alice, forum.id, input, now)
    assert.ok(publication.ok)
    return publication.value
  }

  return { repository, newsletter, announcements, signups, givenForum, givenTalk }
}
