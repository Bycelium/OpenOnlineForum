import assert from 'node:assert/strict'
import { test } from 'node:test'
import { proposalPath } from '../../src/app/paths.ts'
import { browseForums } from '../../src/use_cases/browse_forums/browse_forums.ts'
import { browseProposals } from '../../src/use_cases/browse_proposals/browse_proposals.ts'
import { createForum } from '../../src/use_cases/create_forum/create_forum.ts'
import { proposeTalk } from '../../src/use_cases/propose_talk/propose_talk.ts'
import { alice, forumPublicationFixture } from '../support/forum_publication.ts'
import { openProposalLink } from '../support/public_links.ts'

test('Alice publishes a dated talk proposal that Charlie can read while signed out', async () => {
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
  })
  assert.deepEqual(await browseForums(persistence.forumQueries), [seafloor, birds])
  assert.deepEqual((await browseProposals(persistence.proposalQueries, seafloor.id))?.map(proposal => proposal.id), [sonarTalk.id])

  const creation = await createForum(persistence.forums, alice, {
    name: 'Rethink Scientific Incentives',
    description: 'A place to discuss how incentives shape scientific research.',
  })
  assert.ok(creation.ok)
  const forum = creation.value
  assert.equal(forum.slug, 'rethink-scientific-incentives')
  assert.deepEqual(await browseForums(persistence.forumQueries), [seafloor, forum, birds])
  assert.deepEqual(await browseProposals(persistence.proposalQueries, forum.id), [])

  const author = { ...alice }
  const publication = await proposeTalk(persistence, newsletter, author, forum.id, {
    title: 'Who gets credit for replication?',
    abstract,
  }, () => new Date(publishedAt))
  assert.ok(publication.ok)
  author.handle = 'alice-renamed.example.org'

  const sharedLink = proposalPath(forum.slug, publication.value.slug)
  assert.equal(sharedLink, '/rethink-scientific-incentives/who-gets-credit-for-replication')
  const reading = await openProposalLink(persistence, sharedLink)
  assert.deepEqual(reading, {
    forum,
    proposal: {
      id: publication.value.id,
      forumId: forum.id,
      title: 'Who gets credit for replication?',
      slug: 'who-gets-credit-for-replication',
      abstract,
      format: 'talk',
      author: alice,
      publishedAt,
    },
  })
  assert.ok(reading)
  assert.equal(proposalPath(reading.forum.slug, reading.proposal.slug), sharedLink)
})
