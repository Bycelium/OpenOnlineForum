import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseForumPath, proposalPath, signInReturnPath } from '../../src/app/paths.ts'
import type { Forum } from '../../src/domain/forum.ts'
import type { Talk } from '../../src/domain/talk.ts'
import { forumPublicationFixture } from '../support/forum_publication.ts'
import { openProposalLink } from '../support/public_links.ts'

function givenAnEmptySite() {
  const { repository, givenForum, givenTalk } = forumPublicationFixture()

  return {
    givenForum,
    givenTalk,
    whenOpeningSignInFromProposal(forum: Forum, proposal: Talk) {
      return new URL(signInReturnPath(proposalPath(forum.slug, proposal.slug)), 'https://forum.example.org')
    },
    async thenSignInKeepsThePublicProposalAddress(signIn: URL, forum: Forum, proposal: Talk) {
      assert.equal(signIn.pathname, '/sign-in')
      const returnTo = signIn.searchParams.get('returnTo')
      assert.equal(returnTo, '/caf%C3%A9/%E7%A0%94%E7%A9%B6')
      assert.equal(parseForumPath(returnTo), null)
      assert.deepEqual(await openProposalLink(repository, returnTo), { forum, proposal })
    },
  }
}

test('sign-in from a public proposal preserves the exact Unicode return address', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum({ name: 'Café' })
  const proposal = await fixture.givenTalk(forum, { title: '研究', abstract: 'Compare research methods.' })

  const signIn = fixture.whenOpeningSignInFromProposal(forum, proposal)

  await fixture.thenSignInKeepsThePublicProposalAddress(signIn, forum, proposal)
})
