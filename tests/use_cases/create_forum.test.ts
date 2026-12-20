import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Forum } from '../../src/domain/forum.ts'
import type { Account } from '../../src/domain/account.ts'
import { browseForums } from '../../src/use_cases/browse_forums/browse_forums.ts'
import { createForum, type CreateForumInput, type CreateForumResult } from '../../src/use_cases/create_forum/create_forum.ts'
import { alice, founder, forumPublicationFixture } from '../support/forum_publication.ts'

function givenAnEmptyDirectory() {
  const { persistence, givenForum } = forumPublicationFixture()

  return {
    givenForum,
    whenCreatingForum(creator: Account | null, input: CreateForumInput) {
      return createForum(persistence.forums, creator, input)
    },
    whenCreatingForumsConcurrently(firstInput: CreateForumInput, secondInput: CreateForumInput) {
      return Promise.all([
        createForum(persistence.forums, alice, firstInput),
        createForum(persistence.forums, founder, secondInput),
      ])
    },
    thenCreationIsRejected(result: CreateForumResult, reason: 'invalid_input' | 'sign_in_required') {
      assert.ok(!result.ok)
      assert.equal(result.error, reason)
    },
    thenTheForumIsCreated(result: CreateForumResult) {
      assert.ok(result.ok)
    },
    thenTheExistingForumIsReported(result: CreateForumResult, forum: Forum, attemptedName: string) {
      assert.ok(!result.ok && result.error === 'name_taken', `Expected a conflict for ${attemptedName}`)
      assert.deepEqual(result.forum, forum)
    },
    async thenTheNameResolvesTo(name: string, forum: Forum) {
      assert.deepEqual(await persistence.forumQueries.findForumByName(name), forum)
    },
    async thenOnlyTheseForumsExist(forums: Forum[]) {
      assert.deepEqual(await browseForums(persistence.forumQueries), forums)
    },
    async thenTheDirectoryListsNames(names: string[]) {
      assert.deepEqual((await browseForums(persistence.forumQueries)).map(forum => forum.name).sort(), names)
    },
    async thenOneConcurrentCreationWins(
      [first, second]: [CreateForumResult, CreateForumResult],
      firstInput: CreateForumInput,
      secondInput: CreateForumInput,
    ) {
      const winner = first.ok ? first : second
      const conflict = first.ok ? second : first
      assert.ok(winner.ok)
      assert.ok(!conflict.ok && conflict.error === 'name_taken')
      assert.deepEqual(conflict.forum, winner.value)
      assert.deepEqual(winner.value.createdBy, first.ok ? alice : founder)
      assert.equal(winner.value.description, (first.ok ? firstInput : secondInput).description)
      assert.deepEqual(await browseForums(persistence.forumQueries), [winner.value])
    },
    thenTheNameIsTrimmedAndTheDescriptionIsAbsent(result: CreateForumResult, name: string) {
      assert.ok(result.ok)
      assert.equal(result.value.name, name)
      assert.equal(Object.hasOwn(result.value, 'description'), false)
    },
    thenTheForumUsesSlug(result: CreateForumResult, slug: string) {
      assert.ok(result.ok)
      assert.equal(result.value.slug, slug)
    },
  }
}

test('forum names are unique across creators after normalizing case, whitespace, and Unicode', async () => {
  const fixture = givenAnEmptyDirectory()
  const original = await fixture.givenForum({ name: 'Café Research', description: 'Research discussions.' }, alice)

  for (const name of ['  Café Research  ', 'CAFÉ RESEARCH', 'Café   Research', 'Cafe\u0301 Research']) {
    const duplicate = await fixture.whenCreatingForum(founder, { name, description: 'A different description.' })
    fixture.thenTheExistingForumIsReported(duplicate, original, name)
  }

  await fixture.thenOnlyTheseForumsExist([original])
})

test('names with different accents or punctuation can coexist', async () => {
  const fixture = givenAnEmptyDirectory()
  await fixture.givenForum({ name: 'Café Research' }, alice)

  for (const name of ['Cafe Research', 'Café-Research']) {
    const creation = await fixture.whenCreatingForum(founder, { name })
    fixture.thenTheForumIsCreated(creation)
  }

  await fixture.thenTheDirectoryListsNames(['Cafe Research', 'Café Research', 'Café-Research'])
})

test('forum name lookup and creation treat Greek sigma forms as case-insensitive matches', async () => {
  const fixture = givenAnEmptyDirectory()
  const original = await fixture.givenForum({ name: 'ΚΟΣΜΟΣ' }, alice)

  const duplicate = await fixture.whenCreatingForum(founder, { name: 'κοσμοσ' })

  fixture.thenTheExistingForumIsReported(duplicate, original, 'κοσμοσ')
  await fixture.thenTheNameResolvesTo('κοσμοσ', original)
})

test('concurrent creations of the same normalized forum name keep one forum', async () => {
  const fixture = givenAnEmptyDirectory()
  const firstInput = { name: 'Open   Research', description: 'Alice’s forum.' }
  const secondInput = { name: 'OPEN RESEARCH', description: 'The other founder’s forum.' }

  const creations = await fixture.whenCreatingForumsConcurrently(firstInput, secondInput)

  await fixture.thenOneConcurrentCreationWins(creations, firstInput, secondInput)
})

test('creating a forum requires sign-in', async () => {
  const fixture = givenAnEmptyDirectory()

  const denied = await fixture.whenCreatingForum(null, { name: 'Research Forum' })

  fixture.thenCreationIsRejected(denied, 'sign_in_required')
})

test('forum creation rejects empty and oversized fields', async () => {
  const fixture = givenAnEmptyDirectory()
  const name = 'F'.repeat(160)

  for (const input of [{ name: '  ' }, { name: `${name}F` }, { name, description: 'D'.repeat(501) }]) {
    const creation = await fixture.whenCreatingForum(alice, input)
    fixture.thenCreationIsRejected(creation, 'invalid_input')
  }
})

test('forum creation trims the name and omits a blank description', async () => {
  const fixture = givenAnEmptyDirectory()
  const name = 'F'.repeat(160)

  const creation = await fixture.whenCreatingForum(alice, { name: `  ${name}  `, description: '  ' })

  fixture.thenTheNameIsTrimmedAndTheDescriptionIsAbsent(creation, name)
})

test('forum slugs preserve Unicode and disambiguate punctuation, symbols, and reserved paths', async () => {
  const fixture = givenAnEmptyDirectory()
  for (const [name, slug] of [
    ['Research   Data', 'research-data'],
    ['Research-Data', 'research-data-2'],
    ['Sign in', 'sign-in-2'],
    ['Cafe\u0301 科学', 'café-科学'],
    ['!?', 'forum'],
    ['+$', 'forum-2'],
  ]) {
    const creation = await fixture.whenCreatingForum(alice, { name })
    fixture.thenTheForumUsesSlug(creation, slug)
  }
})
