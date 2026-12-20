import assert from 'node:assert/strict'
import { test } from 'node:test'
import { browseProposals } from '../../src/use_cases/browse_proposals/browse_proposals.ts'
import { proposeTalk } from '../../src/use_cases/propose_talk/propose_talk.ts'
import { readProposal } from '../../src/use_cases/read_proposal/read_proposal.ts'
import { bob, forumPublicationFixture } from '../support/forum_publication.ts'

const talk = { title: 'Rewarding shared research data', abstract: 'Credit the researchers who prepare reusable data.' }

test('saving a proposal hands the newsletter one announcement with its exact public link', async () => {
  const fixture = await givenForumForPublication()
  await fixture.givenTalk(fixture.forum, talk)
  const publishedAt = '2026-12-19T09:30:00.000Z'

  const result = await fixture.whenPublishing(publishedAt)

  assert.ok(result.ok)
  assert.equal(result.newsletter, 'accepted')
  await fixture.thenProposalIsPublic(result.value.id)
  fixture.thenExactlyOneAnnouncementIsHandedOff(result.value.id, publishedAt)
})

test('when saving fails the newsletter receives no announcement', async () => {
  const fixture = await givenForumForPublication()

  const publication = fixture.whenSavingFails()

  await assert.rejects(publication, /Proposal store unavailable/)
  await fixture.thenNoProposalIsPublished()
  fixture.thenNoAnnouncementIsHandedOff()
})

test('a rejected newsletter handoff leaves the saved proposal publicly available', async () => {
  const fixture = await givenForumForPublication()

  const result = await fixture.whenNewsletterIsUnavailable()

  assert.ok(result.ok)
  assert.equal(result.newsletter, 'failed')
  await fixture.thenProposalIsPublic(result.value.id)
})

async function givenForumForPublication() {
  const { persistence, newsletter, announcements, givenForum, givenTalk } = forumPublicationFixture()
  const forum = await givenForum({ name: 'Rethink Scientific Incentives' })
  return {
    forum,
    givenTalk,
    whenPublishing(publishedAt: string) {
      announcements.length = 0
      return proposeTalk(persistence, newsletter, bob, forum.id, talk, () => new Date(publishedAt))
    },
    whenSavingFails() {
      const proposals = { async addProposal() { throw new Error('Proposal store unavailable') } }
      return proposeTalk({ forums: persistence.forums, proposals }, newsletter, bob, forum.id, talk)
    },
    whenNewsletterIsUnavailable() {
      const unavailableNewsletter = {
        async publishProposal() { throw new Error('Newsletter service unavailable') },
      }
      return proposeTalk(persistence, unavailableNewsletter, bob, forum.id, talk)
    },
    async thenProposalIsPublic(proposalId: string) {
      const page = await readProposal(persistence.proposalQueries, forum.id, proposalId)
      assert.equal(page?.proposal.title, talk.title)
    },
    thenExactlyOneAnnouncementIsHandedOff(proposalId: string, publishedAt: string) {
      assert.deepEqual(announcements, [{
        forumId: forum.id,
        proposalId,
        forumName: forum.name,
        proposalTitle: talk.title,
        authorHandle: bob.handle,
        publishedAt,
        proposalPath: '/rethink-scientific-incentives/rewarding-shared-research-data-2',
      }])
    },
    thenNoAnnouncementIsHandedOff() {
      assert.deepEqual(announcements, [])
    },
    async thenNoProposalIsPublished() {
      assert.deepEqual(await browseProposals(persistence.proposalQueries, forum.id), [])
    },
  }
}
