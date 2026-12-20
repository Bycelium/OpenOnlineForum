import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sessionPath } from '../../src/app/paths.ts'
import { browseSessions } from '../../src/use_cases/browse_sessions/browse_sessions.ts'
import { editTalk } from '../../src/use_cases/edit_talk/edit_talk.ts'
import { alice, forumPublicationFixture } from '../support/forum_publication.ts'
import { openSessionLink } from '../support/public_links.ts'

test('Charlie learns the session focuses on sensor calibration from the link Alice already shared', async () => {
  const { persistence, announcements, givenForum, givenTalk } = forumPublicationFixture()
  const forum = await givenForum({ name: 'Field Methods Exchange' })
  const original = await givenTalk(forum, {
    title: 'Comparing calibration across field sites',
    abstract: 'We compared results from three field sites.',
    estimatedDurationMinutes: 10,
    presentationLanguage: 'English',
  }, '2026-12-19T09:00:00.000Z')
  const newer = await givenTalk(forum, undefined, '2026-12-19T12:00:00.000Z')
  const originalLink = sessionPath(forum.slug, original.slug)
  const revisedFields = {
    title: 'Comparing sensor calibration across field sites',
    abstract: 'We tested every sensor against the same reference instrument.',
    estimatedDurationMinutes: 12,
    presentationLanguage: 'English and French',
  }
  const editedAt = '2026-12-20T09:00:00.000Z'

  const correction = await editTalk(persistence.sessions, alice, forum.id, original.id, {
    ...revisedFields, expectedEditedAt: null,
  }, () => new Date(editedAt))

  const revised = { ...original, ...revisedFields, editedAt }
  assert.deepEqual(correction, { ok: true, value: revised })
  assert.deepEqual(await openSessionLink(persistence, originalLink), { forum, session: revised })
  const summaries = await browseSessions(persistence.sessionQueries, forum.id)
  assert.deepEqual(summaries?.map(({ id, title, publishedAt }) => ({ id, title, publishedAt })), [
    { id: newer.id, title: newer.title, publishedAt: newer.publishedAt },
    { id: original.id, title: revised.title, publishedAt: original.publishedAt },
  ])
  assert.equal(announcements.length, 2)
  assert.equal(announcements[0].sessionTitle, original.title)
  assert.equal(announcements[0].sessionPath, originalLink)
})
