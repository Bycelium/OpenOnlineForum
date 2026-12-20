import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readSession } from '../../src/use_cases/read_session/read_session.ts'
import { forumPublicationFixture, methodsTalk } from '../support/forum_publication.ts'
import { openSessionLink } from '../support/public_links.ts'

type SessionReading = Awaited<ReturnType<typeof readSession>>

function givenAnEmptySite() {
  const { persistence, givenForum, givenTalk } = forumPublicationFixture()

  return {
    givenForum,
    givenTalk,
    whenReadingByIds(forumId: string, sessionId: string) {
      return readSession(persistence.sessionQueries, forumId, sessionId)
    },
    whenOpeningPublicLink(path: string) {
      return openSessionLink(persistence, path)
    },
    thenTheReadingsHaveSeparateSessions(
      first: SessionReading,
      second: SessionReading,
      [firstAbstract, secondAbstract]: [string, string],
    ) {
      assert.notEqual(first?.session.id, second?.session.id)
      assert.equal(first?.session.abstract, firstAbstract)
      assert.equal(second?.session.abstract, secondAbstract)
    },
    thenThePageContainsIndependentViews(reading: SessionReading, forum: object, session: object) {
      assert.ok(reading)
      assert.deepEqual(reading, { forum, session })
      assert.notStrictEqual(reading.forum, forum)
      assert.notStrictEqual(reading.session, session)
    },
    thenTheSessionIsUnavailable(reading: SessionReading, path?: string) {
      assert.equal(reading, null, path)
    },
  }
}

test('the public session page returns independent views of the saved forum and talk', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum()
  const session = await fixture.givenTalk(forum)

  const reading = await fixture.whenReadingByIds(forum.id, session.id)

  fixture.thenThePageContainsIndependentViews(reading, forum, session)
})

test('reading same-titled sessions by exact IDs opens their own abstracts', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum()
  const first = await fixture.givenTalk(forum)
  const second = await fixture.givenTalk(forum, {
    ...methodsTalk, abstract: 'Discuss how to reproduce published results.',
  })

  const firstReading = await fixture.whenReadingByIds(forum.id, first.id)
  const secondReading = await fixture.whenReadingByIds(forum.id, second.id)

  fixture.thenTheReadingsHaveSeparateSessions(firstReading, secondReading, [
    'Compare methods.', 'Discuss how to reproduce published results.',
  ])
})

test('a session cannot be read with another forum’s ID', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum()
  const otherForum = await fixture.givenForum({ name: 'Research Methods Exchange' })
  const session = await fixture.givenTalk(forum)

  const reading = await fixture.whenReadingByIds(otherForum.id, session.id)

  fixture.thenTheSessionIsUnavailable(reading)
})

test('a missing session ID is unavailable in an existing forum', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum()
  await fixture.givenTalk(forum)

  const reading = await fixture.whenReadingByIds(forum.id, 'missing')

  fixture.thenTheSessionIsUnavailable(reading)
})

test('malformed links and links to missing forums or talks cannot open a session', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum()
  await fixture.givenTalk(forum)

  for (const path of [
    '/research-forum',
    '/research%ZZ-forum/research-methods',
    '/research-forum/research%2Fmethods',
    '/missing-forum/research-methods',
    '/research-forum/missing-talk',
  ]) {
    const reading = await fixture.whenOpeningPublicLink(path)

    fixture.thenTheSessionIsUnavailable(reading, path)
  }
})
