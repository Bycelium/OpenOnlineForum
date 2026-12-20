import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readProposal } from '../../src/use_cases/read_proposal/read_proposal.ts'
import { forumPublicationFixture, methodsTalk } from '../support/forum_publication.ts'
import { openProposalLink } from '../support/public_links.ts'

type ProposalReading = Awaited<ReturnType<typeof readProposal>>

function givenAnEmptySite() {
  const { persistence, givenForum, givenTalk } = forumPublicationFixture()

  return {
    givenForum,
    givenTalk,
    whenReadingByIds(forumId: string, proposalId: string) {
      return readProposal(persistence.proposalQueries, forumId, proposalId)
    },
    whenOpeningPublicLink(path: string) {
      return openProposalLink(persistence, path)
    },
    thenTheReadingsHaveSeparateProposals(
      first: ProposalReading,
      second: ProposalReading,
      [firstAbstract, secondAbstract]: [string, string],
    ) {
      assert.notEqual(first?.proposal.id, second?.proposal.id)
      assert.equal(first?.proposal.abstract, firstAbstract)
      assert.equal(second?.proposal.abstract, secondAbstract)
    },
    thenThePageContainsIndependentViews(reading: ProposalReading, forum: object, proposal: object) {
      assert.ok(reading)
      assert.deepEqual(reading, { forum, proposal })
      assert.notStrictEqual(reading.forum, forum)
      assert.notStrictEqual(reading.proposal, proposal)
    },
    thenTheProposalIsUnavailable(reading: ProposalReading, path?: string) {
      assert.equal(reading, null, path)
    },
  }
}

test('the public proposal page returns independent views of the saved forum and talk', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum()
  const proposal = await fixture.givenTalk(forum)

  const reading = await fixture.whenReadingByIds(forum.id, proposal.id)

  fixture.thenThePageContainsIndependentViews(reading, forum, proposal)
})

test('reading same-titled proposals by exact IDs opens their own abstracts', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum()
  const first = await fixture.givenTalk(forum)
  const second = await fixture.givenTalk(forum, {
    ...methodsTalk, abstract: 'Discuss how to reproduce published results.',
  })

  const firstReading = await fixture.whenReadingByIds(forum.id, first.id)
  const secondReading = await fixture.whenReadingByIds(forum.id, second.id)

  fixture.thenTheReadingsHaveSeparateProposals(firstReading, secondReading, [
    'Compare methods.', 'Discuss how to reproduce published results.',
  ])
})

test('a proposal cannot be read with another forum’s ID', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum()
  const otherForum = await fixture.givenForum({ name: 'Research Methods Exchange' })
  const proposal = await fixture.givenTalk(forum)

  const reading = await fixture.whenReadingByIds(otherForum.id, proposal.id)

  fixture.thenTheProposalIsUnavailable(reading)
})

test('a missing proposal ID is unavailable in an existing forum', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum()
  await fixture.givenTalk(forum)

  const reading = await fixture.whenReadingByIds(forum.id, 'missing')

  fixture.thenTheProposalIsUnavailable(reading)
})

test('malformed links and links to missing forums or talks cannot open a proposal', async () => {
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

    fixture.thenTheProposalIsUnavailable(reading, path)
  }
})
