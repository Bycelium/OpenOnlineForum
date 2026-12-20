import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseAddSessionPath, sessionPath, addSessionPath } from '../../src/app/paths.ts'
import type { Forum } from '../../src/domain/forum.ts'
import type { Account } from '../../src/domain/account.ts'
import type { Talk, TalkInput } from '../../src/domain/talk.ts'
import { publishTalk } from '../../src/use_cases/publish_talk/publish_talk.ts'
import { readSession } from '../../src/use_cases/read_session/read_session.ts'
import type { Result } from '../../src/use_cases/result.ts'
import { alice, bob, forumPublicationFixture, methodsTalk } from '../support/forum_publication.ts'
import { openSessionLink } from '../support/public_links.ts'

function givenAnEmptySite() {
  const { persistence, newsletter, announcements, givenForum } = forumPublicationFixture()

  return {
    givenForum,
    whenPublishingTalk(author: Account | null, forumId: string, input: TalkInput) {
      return publishTalk(persistence, newsletter, author, forumId, input)
    },
    whenPublishingTalksConcurrently(forum: Forum, first: TalkInput, second: TalkInput) {
      return Promise.all([
        publishTalk(persistence, newsletter, alice, forum.id, first),
        publishTalk(persistence, newsletter, bob, forum.id, second),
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
      assert.deepEqual((await readSession(persistence.sessionQueries, forum.id, first.value.id))?.session, first.value)
      assert.deepEqual((await readSession(persistence.sessionQueries, forum.id, second.value.id))?.session, second.value)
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
    thenTheSavedTalkUsesDetails(result: Result<Talk>, expected: TalkInput) {
      assert.ok(result.ok)
      assert.equal(result.value.title, expected.title)
      assert.equal(result.value.abstract, expected.abstract)
      assert.equal(result.value.estimatedDurationMinutes, expected.estimatedDurationMinutes)
      assert.equal(result.value.presentationLanguage, expected.presentationLanguage)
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
    async thenTheSessionFormAndTalkHaveDistinctLinks(forum: Forum, result: Result<Talk>) {
      assert.ok(result.ok)
      const editorPath = addSessionPath(forum.slug)
      const talkPath = sessionPath(forum.slug, result.value.slug)
      assert.equal(editorPath, '/research-forum/propose')
      assert.equal(parseAddSessionPath(editorPath), forum.slug)
      assert.equal(await openSessionLink(persistence, editorPath), null)
      assert.equal(talkPath, '/research-forum/propose-2')
      assert.equal(parseAddSessionPath(talkPath), null)
      assert.deepEqual(await openSessionLink(persistence, talkPath), { forum, session: result.value })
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
    forum, { ...methodsTalk, title, abstract: firstAbstract }, { ...methodsTalk, title, abstract: secondAbstract },
  )

  await fixture.thenTheTalksHaveSeparatePublicSlugsAndAuthors(forum, publications, [firstAbstract, secondAbstract])
})

test('publishing a talk requires sign-in', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum()

  const denied = await fixture.whenPublishingTalk(null, forum.id, methodsTalk)

  fixture.thenPublicationIsRejected(denied, 'sign_in_required')
})

test('a session requires an existing forum', async () => {
  const fixture = givenAnEmptySite()

  const denied = await fixture.whenPublishingTalk(alice, 'missing', methodsTalk)

  fixture.thenPublicationIsRejected(denied, 'not_found')
})

test('publication rejects empty and oversized session fields', async () => {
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
    const publication = await fixture.whenPublishingTalk(alice, forum.id, { ...methodsTalk, title, abstract, ...invalid })
    fixture.thenPublicationIsRejected(publication, 'invalid_input')
  }
})

test('publication trims text fields and saves durations at both limits', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum()
  const title = 'T'.repeat(160)
  const abstract = 'A'.repeat(4_000)
  const presentationLanguage = '語'.repeat(60)

  for (const estimatedDurationMinutes of [1, 90]) {
    const publication = await fixture.whenPublishingTalk(alice, forum.id, {
      title: `  ${title}  `, abstract: `  ${abstract}  `, estimatedDurationMinutes, presentationLanguage: `  ${presentationLanguage}  `,
    })
    fixture.thenTheSavedTalkUsesDetails(publication, { title, abstract, estimatedDurationMinutes, presentationLanguage })
  }
})

test('Alice can publish talks with the same slug in two forums another person founded', async () => {
  const fixture = givenAnEmptySite()
  const firstForum = await fixture.givenForum()
  const secondForum = await fixture.givenForum({ name: 'Research Methods Exchange' })

  const first = await fixture.whenPublishingTalk(alice, firstForum.id, methodsTalk)
  const second = await fixture.whenPublishingTalk(alice, secondForum.id, methodsTalk)

  fixture.thenEachForumHasItsOwnTalkWithSlug([firstForum, secondForum], [first, second], 'research-methods')
})

test('a talk titled Propose keeps the forum’s session form link available', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum()

  const publication = await fixture.whenPublishingTalk(alice, forum.id, { ...methodsTalk, title: 'Propose' })

  await fixture.thenTheSessionFormAndTalkHaveDistinctLinks(forum, publication)
})

test('talk slugs preserve Unicode and handle titles made entirely of punctuation', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum({ name: 'Talk routes' })

  for (const [title, slug] of [
    ['E\u0301criture et 研究', 'écriture-et-研究'],
    ['?#', 'session'],
  ]) {
    const publication = await fixture.whenPublishingTalk(alice, forum.id, { ...methodsTalk, title, abstract: 'Research talks.' })
    fixture.thenTheTalkUsesSlug(publication, slug)
  }
})
