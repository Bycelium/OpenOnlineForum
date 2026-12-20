import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseProposeSessionPath, proposalPath, proposeSessionPath } from '../../src/app/paths.ts'
import type { Forum } from '../../src/domain/forum.ts'
import type { Account } from '../../src/domain/account.ts'
import type { Talk } from '../../src/domain/talk.ts'
import { proposeTalk, type ProposeTalkInput } from '../../src/use_cases/propose_talk/propose_talk.ts'
import { readProposal } from '../../src/use_cases/read_proposal/read_proposal.ts'
import type { Result } from '../../src/use_cases/result.ts'
import { alice, bob, forumPublicationFixture, methodsTalk } from '../support/forum_publication.ts'
import { openProposalLink } from '../support/public_links.ts'

function givenAnEmptySite() {
  const { persistence, newsletter, announcements, givenForum } = forumPublicationFixture()

  return {
    givenForum,
    whenPublishingTalk(author: Account | null, forumId: string, input: ProposeTalkInput) {
      return proposeTalk(persistence, newsletter, author, forumId, input)
    },
    whenPublishingTalksConcurrently(forum: Forum, first: ProposeTalkInput, second: ProposeTalkInput) {
      return Promise.all([
        proposeTalk(persistence, newsletter, alice, forum.id, first),
        proposeTalk(persistence, newsletter, bob, forum.id, second),
      ])
    },
    async thenTheTalksHaveSeparatePublicSlugsAndAuthors(
      forum: Forum,
      [first, second]: [Result<Talk>, Result<Talk>],
      [firstAbstract, secondAbstract]: [string, string],
    ) {
      assert.ok(first.ok && second.ok)
      assert.notEqual(first.value.id, second.value.id)
      assert.equal(first.value.slug, 'who-gets-credit')
      assert.equal(second.value.slug, 'who-gets-credit-2')
      assert.deepEqual((await readProposal(persistence.proposalQueries, forum.id, first.value.id))?.proposal, first.value)
      assert.deepEqual((await readProposal(persistence.proposalQueries, forum.id, second.value.id))?.proposal, second.value)
      assert.equal(first.value.abstract, firstAbstract)
      assert.equal(second.value.abstract, secondAbstract)
      assert.deepEqual(first.value.author, alice)
      assert.deepEqual(second.value.author, bob)
    },
    thenPublicationIsRejected(result: Result<Talk>, reason: 'sign_in_required' | 'invalid_input' | 'not_found') {
      assert.ok(!result.ok)
      assert.equal(result.error, reason)
      assert.deepEqual(announcements, [])
    },
    thenTheSavedTalkUsesTrimmedFields(result: Result<Talk>, title: string, abstract: string) {
      assert.ok(result.ok)
      assert.equal(result.value.title, title)
      assert.equal(result.value.abstract, abstract)
      assert.equal(result.value.format, 'talk')
    },
    thenEachForumHasItsOwnTalkWithSlug(
      [firstForum, secondForum]: [Forum, Forum],
      [first, second]: [Result<Talk>, Result<Talk>],
      slug: string,
    ) {
      assert.notEqual(firstForum.id, secondForum.id)
      assert.ok(first.ok && second.ok)
      assert.notEqual(first.value.id, second.value.id)
      assert.equal(first.value.forumId, firstForum.id)
      assert.equal(second.value.forumId, secondForum.id)
      assert.equal(first.value.slug, slug)
      assert.equal(second.value.slug, first.value.slug)
    },
    thenTheTalkUsesSlug(result: Result<Talk>, slug: string) {
      assert.ok(result.ok)
      assert.equal(result.value.slug, slug)
    },
    async thenTheProposalFormAndTalkHaveDistinctLinks(forum: Forum, result: Result<Talk>) {
      assert.ok(result.ok)
      const editorPath = proposeSessionPath(forum.slug)
      const talkPath = proposalPath(forum.slug, result.value.slug)
      assert.equal(editorPath, '/research-forum/propose')
      assert.equal(parseProposeSessionPath(editorPath), forum.slug)
      assert.equal(await openProposalLink(persistence, editorPath), null)
      assert.equal(talkPath, '/research-forum/propose-2')
      assert.equal(parseProposeSessionPath(talkPath), null)
      assert.deepEqual(await openProposalLink(persistence, talkPath), { forum, proposal: result.value })
    },
  }
}

test('concurrent talks with the same title keep separate public slugs and authors', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum({ name: 'Research Credit' })
  const title = 'Who gets credit?'
  const firstAbstract = 'Credit journal and data contributions.'
  const secondAbstract = 'Credit fieldwork and peer review.'

  const publications = await fixture.whenPublishingTalksConcurrently(
    forum, { title, abstract: firstAbstract }, { title, abstract: secondAbstract },
  )

  await fixture.thenTheTalksHaveSeparatePublicSlugsAndAuthors(forum, publications, [firstAbstract, secondAbstract])
})

test('publishing a talk requires sign-in', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum()

  const denied = await fixture.whenPublishingTalk(null, forum.id, methodsTalk)

  fixture.thenPublicationIsRejected(denied, 'sign_in_required')
})

test('a proposal requires an existing forum', async () => {
  const fixture = givenAnEmptySite()

  const denied = await fixture.whenPublishingTalk(alice, 'missing', methodsTalk)

  fixture.thenPublicationIsRejected(denied, 'not_found')
})

test('publication rejects empty and oversized proposal fields', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum()
  const title = 'T'.repeat(160)
  const abstract = 'A'.repeat(4_000)

  for (const invalid of [
    { title: '  ' },
    { title: `${title}T` },
    { abstract: '  ' },
    { abstract: `${abstract}A` },
  ]) {
    const publication = await fixture.whenPublishingTalk(alice, forum.id, { title, abstract, ...invalid })
    fixture.thenPublicationIsRejected(publication, 'invalid_input')
  }
})

test('publication trims the title and abstract and records the talk format', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum()
  const title = 'T'.repeat(160)
  const abstract = 'A'.repeat(4_000)

  const publication = await fixture.whenPublishingTalk(alice, forum.id, {
    title: `  ${title}  `, abstract: `  ${abstract}  `,
  })

  fixture.thenTheSavedTalkUsesTrimmedFields(publication, title, abstract)
})

test('Alice can publish talks with the same slug in two forums another person founded', async () => {
  const fixture = givenAnEmptySite()
  const firstForum = await fixture.givenForum()
  const secondForum = await fixture.givenForum({ name: 'Research Methods Exchange' })

  const first = await fixture.whenPublishingTalk(alice, firstForum.id, methodsTalk)
  const second = await fixture.whenPublishingTalk(alice, secondForum.id, methodsTalk)

  fixture.thenEachForumHasItsOwnTalkWithSlug([firstForum, secondForum], [first, second], 'research-methods')
})

test('a talk titled Propose keeps the forum’s proposal form link available', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum()

  const publication = await fixture.whenPublishingTalk(alice, forum.id, { ...methodsTalk, title: 'Propose' })

  await fixture.thenTheProposalFormAndTalkHaveDistinctLinks(forum, publication)
})

test('talk slugs preserve Unicode and handle titles made entirely of punctuation', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum({ name: 'Talk routes' })

  for (const [title, slug] of [
    ['E\u0301criture et 研究', 'écriture-et-研究'],
    ['?#', 'session'],
  ]) {
    const publication = await fixture.whenPublishingTalk(alice, forum.id, { title, abstract: 'Research talks.' })
    fixture.thenTheTalkUsesSlug(publication, slug)
  }
})
