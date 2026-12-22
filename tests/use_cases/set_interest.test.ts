import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BookmarkPermissionRequired } from '../../src/ports/repositories/bookmark_repository.ts'
import { browseInterests } from '../../src/use_cases/browse_sessions/browse_interests.ts'
import { editTalk } from '../../src/use_cases/edit_talk/edit_talk.ts'
import { setInterest } from '../../src/use_cases/mark_interest/set_interest.ts'
import { alice, bob, forumPublicationFixture, founder, methodsTalk } from '../support/forum_publication.ts'

async function givenPublishedTalk() {
  const { persistence, givenForum, givenTalk } = forumPublicationFixture()
  const forum = await givenForum()
  const talk = await givenTalk(forum)
  return { persistence, forum, talk }
}

test('interest counts participants by DID and survives new handles and talk edits', async () => {
  const { persistence, forum, talk } = await givenPublishedTalk()
  const { interestQueries, sessions } = persistence
  const renamed = { ...bob, handle: 'new.example.org' }
  for (const reader of [bob, founder, renamed]) {
    assert.ok((await setInterest(persistence, reader, forum.id, talk.id, true)).ok)
  }
  const revised = await editTalk(sessions, alice, forum.id, talk.id, {
    ...methodsTalk, title: 'A revised title', expectedEditedAt: null,
  }, () => new Date())
  assert.ok(revised.ok)
  const summary = { sessionId: talk.id, count: 3, interested: true }
  assert.deepEqual(await browseInterests(interestQueries, forum.id, renamed), [summary])
  assert.deepEqual(await browseInterests(interestQueries, forum.id, null), [{ ...summary, interested: false }])
  for (const reader of [renamed, bob]) {
    assert.ok((await setInterest(persistence, reader, forum.id, talk.id, false)).ok)
  }
  assert.deepEqual(await browseInterests(interestQueries, forum.id, founder), [{ ...summary, count: 2 }])
  assert.deepEqual(await browseInterests(interestQueries, forum.id, bob), [{ ...summary, count: 2, interested: false }])
  assert.equal(await browseInterests(interestQueries, 'missing', bob), null)
})

test('the author always counts exactly once and neither action writes a bookmark', async () => {
  const { persistence, forum, talk } = await givenPublishedTalk()
  const author = { ...alice, handle: 'changed.example.org' }
  const noWrites = { ...persistence, bookmarks: { async setInterest() { assert.fail('An author has no bookmark') } } }
  assert.ok((await setInterest(noWrites, author, forum.id, talk.id, true)).ok)
  assert.equal((await setInterest(noWrites, author, forum.id, talk.id, false)).ok, false)
  assert.deepEqual(await browseInterests(persistence.interestQueries, forum.id, author), [
    { sessionId: talk.id, count: 1, interested: true },
  ])
})

test('a valid signed-in participant and the authoritative talk in this forum are required', async () => {
  const { persistence, forum, talk } = await givenPublishedTalk()
  const noWrites = { ...persistence, bookmarks: { async setInterest() { assert.fail('Unexpected write') } } }
  for (const interested of [true, false]) {
    assert.equal((await setInterest(noWrites, null, forum.id, talk.id, interested)).ok, false)
    assert.equal((await setInterest(noWrites, bob, forum.id, 'missing', interested)).ok, false)
    assert.equal((await setInterest(noWrites, bob, 'another', talk.id, interested)).ok, false)
  }
})

test('a refused or unavailable participant write leaves the previous interest intact', async () => {
  const { persistence, forum, talk } = await givenPublishedTalk()
  const refused = { async setInterest() { throw new BookmarkPermissionRequired() } }
  const unavailable = { async setInterest() { throw new Error('Provider unavailable') } }
  for (const interested of [true, false]) {
    const before = await browseInterests(persistence.interestQueries, forum.id, bob)
    const result = await setInterest({ ...persistence, bookmarks: refused }, bob, forum.id, talk.id, interested)
    assert.ok(!result.ok)
    assert.equal(result.error, 'forbidden')
    await assert.rejects(setInterest({ ...persistence, bookmarks: unavailable }, bob, forum.id, talk.id, interested))
    assert.deepEqual(await browseInterests(persistence.interestQueries, forum.id, bob), before)
    assert.ok((await setInterest(persistence, bob, forum.id, talk.id, interested)).ok)
  }
})

test('bookmarks and counts stay in their forum when two talks share a title and slug', async () => {
  const { persistence, givenForum, givenTalk } = forumPublicationFixture()
  const ocean = await givenForum({ name: 'Mapping the Ocean Floor' })
  const birds = await givenForum({ name: 'Urban Bird Ecology' })
  const survey = await givenTalk(ocean)
  const census = await givenTalk(birds)
  assert.equal(survey.slug, census.slug)
  const interests = (forumId: string) => browseInterests(persistence.interestQueries, forumId, bob)

  assert.ok((await setInterest(persistence, bob, ocean.id, survey.id, true)).ok)
  for (const [wrongForum, sessionId, interested] of [[ocean, census.id, true], [birds, survey.id, false]] as const) {
    const result = await setInterest(persistence, bob, wrongForum.id, sessionId, interested)
    assert.ok(!result.ok)
    assert.equal(result.error, 'not_found')
  }
  assert.deepEqual(await interests(ocean.id), [{ sessionId: survey.id, count: 2, interested: true }])
  assert.deepEqual(await interests(birds.id), [{ sessionId: census.id, count: 1, interested: false }])

  assert.ok((await setInterest(persistence, bob, birds.id, census.id, true)).ok)
  assert.ok((await setInterest(persistence, bob, ocean.id, survey.id, false)).ok)
  assert.deepEqual(await interests(ocean.id), [{ sessionId: survey.id, count: 1, interested: false }])
  assert.deepEqual(await interests(birds.id), [{ sessionId: census.id, count: 2, interested: true }])
})
