import assert from 'node:assert/strict'
import { test } from 'node:test'
import { browseInterests } from '../../src/use_cases/browse_sessions/browse_interests.ts'
import { browseSessions } from '../../src/use_cases/browse_sessions/browse_sessions.ts'
import { setInterest } from '../../src/use_cases/mark_interest/set_interest.ts'
import { publishTalk } from '../../src/use_cases/publish_talk/publish_talk.ts'
import { bob, forumPublicationFixture, methodsTalk } from '../support/forum_publication.ts'

test('Bob finds the talks he wants to attend and removes one when his plans change', async () => {
  const { persistence, givenForum, givenTalk } = forumPublicationFixture()
  const forum = await givenForum({ name: 'Mapping the Ocean Floor' })
  const sonar = await givenTalk(forum, { ...methodsTalk, title: 'What a sonar pass can miss' })
  const map = await publishTalk(persistence, bob, forum.id, {
    ...methodsTalk, title: 'A shared bathymetry map for a changing shoreline',
  })
  assert.ok(map.ok)
  await givenTalk(forum, { ...methodsTalk, title: 'Comparing multibeam surveys' })

  const summaries = await browseSessions(persistence.sessionQueries, forum.id)
  assert.ok(summaries)
  const before = await browseInterests(persistence.interestQueries, forum.id, null)
  assert.equal(before?.find(row => row.sessionId === sonar.id)?.count, 1)

  const interests = () => browseInterests(persistence.interestQueries, forum.id, bob)
  const myInterests = async () => {
    const rows = await interests()
    return summaries.filter(talk => rows?.some(row => row.sessionId === talk.id && row.interested))
      .map(talk => talk.title)
  }

  assert.ok((await setInterest(persistence, bob, forum.id, sonar.id, true)).ok)
  assert.equal((await interests())?.find(row => row.sessionId === sonar.id)?.count, 2)
  assert.deepEqual(await myInterests(), [map.value.title, sonar.title])

  assert.ok((await setInterest(persistence, bob, forum.id, sonar.id, false)).ok)
  assert.equal((await interests())?.find(row => row.sessionId === sonar.id)?.count, 1)
  assert.deepEqual(await myInterests(), [map.value.title])
})
