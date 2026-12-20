import assert from 'node:assert/strict'
import { test } from 'node:test'
import { browseSessions } from '../../src/use_cases/browse_sessions/browse_sessions.ts'
import { publishTalk } from '../../src/use_cases/publish_talk/publish_talk.ts'
import { readSession } from '../../src/use_cases/read_session/read_session.ts'
import { bob, forumPublicationFixture } from '../support/forum_publication.ts'

const talk = {
  title: 'Rewarding shared research data', abstract: 'Credit the researchers who prepare reusable data.',
  estimatedDurationMinutes: 5, presentationLanguage: 'French',
}

test('saving a session hands the newsletter one announcement with its exact public link', async () => {
  const fixture = await givenForumForPublication()
  await fixture.givenTalk(fixture.forum, talk)
  const publishedAt = '2026-12-19T09:30:00.000Z'

  const result = await fixture.whenPublishing(publishedAt)

  assert.ok(result.ok)
  assert.equal(result.newsletter, 'accepted')
  await fixture.thenSessionIsPublic(result.value.id)
  fixture.thenExactlyOneAnnouncementIsHandedOff(result.value.id, publishedAt)
})

test('when saving fails the newsletter receives no announcement', async () => {
  const fixture = await givenForumForPublication()

  const publication = fixture.whenSavingFails()

  await assert.rejects(publication, /Session store unavailable/)
  await fixture.thenNoSessionIsPublished()
  fixture.thenNoAnnouncementIsHandedOff()
})

test('a rejected newsletter handoff leaves the saved session publicly available', async () => {
  const fixture = await givenForumForPublication()

  const result = await fixture.whenNewsletterIsUnavailable()

  assert.ok(result.ok)
  assert.equal(result.newsletter, 'failed')
  await fixture.thenSessionIsPublic(result.value.id)
})

async function givenForumForPublication() {
  const { persistence, newsletter, announcements, givenForum, givenTalk } = forumPublicationFixture()
  const forum = await givenForum({ name: 'Rethink Scientific Incentives' })
  return {
    forum,
    givenTalk,
    whenPublishing(publishedAt: string) {
      announcements.length = 0
      return publishTalk(persistence, newsletter, bob, forum.id, talk, () => new Date(publishedAt))
    },
    whenSavingFails() {
      const sessions = { async addSession() { throw new Error('Session store unavailable') } }
      return publishTalk({ forums: persistence.forums, sessions }, newsletter, bob, forum.id, talk)
    },
    whenNewsletterIsUnavailable() {
      const unavailableNewsletter = {
        async publishSession() { throw new Error('Newsletter service unavailable') },
      }
      return publishTalk(persistence, unavailableNewsletter, bob, forum.id, talk)
    },
    async thenSessionIsPublic(sessionId: string) {
      const page = await readSession(persistence.sessionQueries, forum.id, sessionId)
      assert.equal(page?.session.title, talk.title)
    },
    thenExactlyOneAnnouncementIsHandedOff(sessionId: string, publishedAt: string) {
      assert.deepEqual(announcements, [{
        forumId: forum.id,
        sessionId,
        forumName: forum.name,
        sessionTitle: talk.title,
        authorHandle: bob.handle,
        publishedAt,
        sessionPath: '/rethink-scientific-incentives/rewarding-shared-research-data-2',
      }])
    },
    thenNoAnnouncementIsHandedOff() {
      assert.deepEqual(announcements, [])
    },
    async thenNoSessionIsPublished() {
      assert.deepEqual(await browseSessions(persistence.sessionQueries, forum.id), [])
    },
  }
}
