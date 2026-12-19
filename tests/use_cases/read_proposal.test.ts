import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readProposal } from '../../src/use_cases/read_proposal/read_proposal.ts'
import { forumPublicationFixture, methodsTalk } from '../support/forum_publication.ts'

type ProposalReading = Awaited<ReturnType<typeof readProposal>>

function givenAnEmptySite() {
  const { repository, givenForum, givenTalk } = forumPublicationFixture()

  return {
    givenForum,
    givenTalk,
    whenReadingByIds(forumId: string, proposalId: string) {
      return readProposal(repository, forumId, proposalId)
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
    thenTheProposalIsUnavailable(reading: ProposalReading) {
      assert.equal(reading, null)
    },
  }
}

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
