import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { SessionSummary } from '../../src/ports/queries/session_queries.ts'
import { browseSessions } from '../../src/use_cases/browse_sessions/browse_sessions.ts'
import { alice, forumPublicationFixture, methodsTalk } from '../support/forum_publication.ts'

type SessionList = Awaited<ReturnType<typeof browseSessions>>

function givenAnEmptySite() {
  const { persistence, givenForum, givenTalk } = forumPublicationFixture()

  return {
    givenForum,
    givenTalk,
    whenBrowsingForum(forumId: string) {
      return browseSessions(persistence.sessionQueries, forumId)
    },
    thenTheListShowsOnly(sessions: SessionList, expected: readonly SessionSummary[]) {
      assert.deepEqual(sessions, expected)
    },
    thenTheForumIsUnavailable(sessions: SessionList) {
      assert.equal(sessions, null)
    },
  }
}

test('a missing forum has no available session list', async () => {
  const fixture = givenAnEmptySite()

  const sessions = await fixture.whenBrowsingForum('missing')

  fixture.thenTheForumIsUnavailable(sessions)
})

test('browsing lists only the forum’s sessions newest first, breaking timestamp ties by publication order', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum()
  const otherForum = await fixture.givenForum({ name: 'Research Methods Exchange' })
  const newerTime = '2026-12-19T09:15:00.000Z'
  const olderTime = '2026-12-19T09:00:00.000Z'
  const first = await fixture.givenTalk(forum, methodsTalk, newerTime)
  const second = await fixture.givenTalk(forum, {
    ...methodsTalk, abstract: 'Discuss how to reproduce published results.',
  }, newerTime)
  const older = await fixture.givenTalk(forum, methodsTalk, olderTime)
  await fixture.givenTalk(otherForum)

  const sessions = await fixture.whenBrowsingForum(forum.id)

  fixture.thenTheListShowsOnly(sessions, [
    { id: second.id, slug: 'research-methods-2', title: 'Research methods', format: 'talk', author: alice, publishedAt: newerTime },
    { id: first.id, slug: 'research-methods', title: 'Research methods', format: 'talk', author: alice, publishedAt: newerTime },
    { id: older.id, slug: 'research-methods-3', title: 'Research methods', format: 'talk', author: alice, publishedAt: olderTime },
  ])
})
