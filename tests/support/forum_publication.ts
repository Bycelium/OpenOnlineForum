import assert from 'node:assert/strict'
import { createInMemoryPersistence } from '../../src/adapters/persistence/in_memory/index.ts'
import type { Forum } from '../../src/domain/forum.ts'
import type { Account } from '../../src/domain/account.ts'
import type { TalkInput } from '../../src/domain/talk.ts'
import { createForum, type CreateForumInput } from '../../src/use_cases/create_forum/create_forum.ts'
import { publishTalk } from '../../src/use_cases/publish_talk/publish_talk.ts'
import { recordingForumNewsletter } from './forum_newsletter.ts'

export const alice = { did: 'did:plc:alice', handle: 'alice.example.org' }
export const bob = { did: 'did:plc:bob', handle: 'bob.example.org' }
export const founder = { did: 'did:plc:founder', handle: 'founder.example.org' }
export const methodsTalk = {
  title: 'Research methods', abstract: 'Compare methods.', estimatedDurationMinutes: 15, presentationLanguage: 'English',
}

export function forumPublicationFixture() {
  const persistence = createInMemoryPersistence()
  const { newsletter, announcements, signups } = recordingForumNewsletter()
  async function givenForum(input: CreateForumInput = { name: 'Research Forum' }, creator: Account = founder) {
    const creation = await createForum(persistence.forums, creator, input)
    assert.ok(creation.ok)
    return creation.value
  }

  async function givenTalk(forum: Forum, input: TalkInput = methodsTalk, publishedAt?: string) {
    const now = publishedAt ? () => new Date(publishedAt) : undefined
    const publication = await publishTalk(persistence, newsletter, alice, forum.id, input, now)
    assert.ok(publication.ok)
    return publication.value
  }

  return { persistence, newsletter, announcements, signups, givenForum, givenTalk }
}
