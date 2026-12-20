import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sessionPath } from '../../src/app/paths.ts'
import { browseForums } from '../../src/use_cases/browse_forums/browse_forums.ts'
import { browseSessions } from '../../src/use_cases/browse_sessions/browse_sessions.ts'
import { createForum } from '../../src/use_cases/create_forum/create_forum.ts'
import { publishTalk } from '../../src/use_cases/publish_talk/publish_talk.ts'
import { alice, forumPublicationFixture } from '../support/forum_publication.ts'
import { openSessionLink } from '../support/public_links.ts'

test('Alice publishes a talk that Charlie can read while signed out', async () => {
  const { persistence, newsletter, givenForum, givenTalk } = forumPublicationFixture()
  const publishedAt = '2026-12-19T09:00:00.000Z'
  const abstract = `Replication work can take months. Who gets credit when a team checks a published result?

I’ll compare how journals and funders recognize replication work and suggest a way to credit the people who do it.`

  assert.deepEqual(await browseForums(persistence.forumQueries), [])
  const birds = await givenForum({ name: 'Urban Bird Ecology' })
  const seafloor = await givenForum({ name: 'Mapping the Ocean Floor' })
  const sonarTalk = await givenTalk(seafloor, {
    title: 'What a sonar pass can miss',
    abstract: 'I’ll show how narrow gaps between survey lines can hide small features on the seafloor.',
    estimatedDurationMinutes: 5,
    presentationLanguage: 'English',
  })
  assert.deepEqual(await browseForums(persistence.forumQueries), [seafloor, birds])
  assert.deepEqual((await browseSessions(persistence.sessionQueries, seafloor.id))?.map(session => session.id), [sonarTalk.id])

  const creation = await createForum(persistence.forums, alice, {
    name: 'Rethink Scientific Incentives',
    description: 'A place to discuss how incentives shape scientific research.',
  })
  assert.ok(creation.ok)
  const forum = creation.value
  assert.equal(forum.slug, 'rethink-scientific-incentives')
  assert.deepEqual(await browseForums(persistence.forumQueries), [seafloor, forum, birds])
  assert.deepEqual(await browseSessions(persistence.sessionQueries, forum.id), [])

  const author = { ...alice }
  const publication = await publishTalk(persistence, newsletter, author, forum.id, {
    title: 'Who gets credit for replication?',
    abstract,
    estimatedDurationMinutes: 15,
    presentationLanguage: 'English',
  }, () => new Date(publishedAt))
  assert.ok(publication.ok)
  author.handle = 'alice-renamed.example.org'

  const sharedLink = sessionPath(forum.slug, publication.value.slug)
  assert.equal(sharedLink, '/rethink-scientific-incentives/who-gets-credit-for-replication')
  const reading = await openSessionLink(persistence, sharedLink)
  assert.deepEqual(reading, {
    forum,
    session: {
      id: publication.value.id,
      forumId: forum.id,
      title: 'Who gets credit for replication?',
      slug: 'who-gets-credit-for-replication',
      abstract,
      estimatedDurationMinutes: 15,
      presentationLanguage: 'English',
      format: 'talk',
      author: alice,
      publishedAt,
    },
  })
  assert.ok(reading)
  assert.equal(sessionPath(reading.forum.slug, reading.session.slug), sharedLink)
})
