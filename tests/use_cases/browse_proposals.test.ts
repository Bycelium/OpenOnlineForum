import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ProposalSummary } from '../../src/ports/queries/proposal_queries.ts'
import { browseProposals } from '../../src/use_cases/browse_proposals/browse_proposals.ts'
import { alice, forumPublicationFixture, methodsTalk } from '../support/forum_publication.ts'

type ProposalList = Awaited<ReturnType<typeof browseProposals>>

function givenAnEmptySite() {
  const { persistence, givenForum, givenTalk } = forumPublicationFixture()

  return {
    givenForum,
    givenTalk,
    whenBrowsingForum(forumId: string) {
      return browseProposals(persistence.proposalQueries, forumId)
    },
    thenTheListShowsOnly(proposals: ProposalList, expected: readonly ProposalSummary[]) {
      assert.deepEqual(proposals, expected)
    },
    thenTheForumIsUnavailable(proposals: ProposalList) {
      assert.equal(proposals, null)
    },
  }
}

test('a missing forum has no available proposal list', async () => {
  const fixture = givenAnEmptySite()

  const proposals = await fixture.whenBrowsingForum('missing')

  fixture.thenTheForumIsUnavailable(proposals)
})

test('browsing lists only the forum’s proposals newest first, breaking timestamp ties by publication order', async () => {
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

  const proposals = await fixture.whenBrowsingForum(forum.id)

  fixture.thenTheListShowsOnly(proposals, [
    { id: second.id, slug: 'research-methods-2', title: 'Research methods', format: 'talk', author: alice, publishedAt: newerTime },
    { id: first.id, slug: 'research-methods', title: 'Research methods', format: 'talk', author: alice, publishedAt: newerTime },
    { id: older.id, slug: 'research-methods-3', title: 'Research methods', format: 'talk', author: alice, publishedAt: olderTime },
  ])
})
