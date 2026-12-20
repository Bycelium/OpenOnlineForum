import assert from 'node:assert/strict'
import { test } from 'node:test'
import { editTalk } from '../../src/use_cases/edit_talk/edit_talk.ts'
import { readSession } from '../../src/use_cases/read_session/read_session.ts'
import { alice, bob, forumPublicationFixture, methodsTalk } from '../support/forum_publication.ts'

const editedFields = { ...methodsTalk, title: 'Comparing research methods', abstract: 'Compare data collection methods.' }
const firstEdit = { ...editedFields, expectedEditedAt: null }
const now = () => new Date('2026-12-20T00:00:00.000Z')

async function givenPublishedTalk() {
  const { persistence, givenForum, givenTalk } = forumPublicationFixture()
  const forum = await givenForum()
  const talk = await givenTalk(forum, methodsTalk, '2026-12-19T00:00:00.000Z')
  const { sessions, sessionQueries } = persistence
  return { forum, talk, sessions, sessionQueries, givenForum }
}

test('only the publishing DID can edit a talk, including after an author handle change', async () => {
  const { forum, talk, sessions, sessionQueries, givenForum } = await givenPublishedTalk()
  const otherForum = await givenForum({ name: 'Another research forum' })
  for (const [account, forumId, expectedError] of [
    [null, forum.id, 'sign_in_required'],
    [bob, forum.id, 'forbidden'],
    [forum.createdBy, forum.id, 'forbidden'],
    [alice, otherForum.id, 'not_found'],
  ] as const) {
    const rejected = await editTalk(sessions, account, forumId, talk.id, firstEdit, now)
    assert.ok(!rejected.ok)
    assert.equal(rejected.error, expectedError)
  }
  assert.deepEqual((await readSession(sessionQueries, forum.id, talk.id))?.session, talk)

  const sameAccount = { ...alice, handle: 'new-alice.example.org' }
  const edited = await editTalk(sessions, sameAccount, forum.id, talk.id, firstEdit, now)
  assert.deepEqual(edited, { ok: true, value: { ...talk, ...editedFields, editedAt: now().toISOString() } })
})

test('editing rejects empty and oversized fields and trims valid fields at their limits', async () => {
  const { forum, talk, sessions, sessionQueries } = await givenPublishedTalk()
  const title = 'T'.repeat(160)
  const abstract = 'A'.repeat(4_000)
  for (const field of [
    { title: '  ' }, { title: `${title}T` }, { abstract: '  ' }, { abstract: `${abstract}A` },
    { estimatedDurationMinutes: 12.5 }, { presentationLanguage: ' \u2028English' },
  ]) {
    const rejected = await editTalk(sessions, alice, forum.id, talk.id, { ...firstEdit, ...field }, now)
    assert.ok(!rejected.ok)
    assert.equal(rejected.error, 'invalid_input')
  }
  assert.deepEqual((await readSession(sessionQueries, forum.id, talk.id))?.session, talk)

  const saved = await editTalk(sessions, alice, forum.id, talk.id, {
    ...methodsTalk, title: `  ${title}  `, abstract: `  ${abstract}  `, expectedEditedAt: null,
  }, now)
  assert.deepEqual(saved, { ok: true, value: { ...talk, title, abstract, editedAt: now().toISOString() } })
})

test('saving identical trimmed details preserves the talk’s current revision', async () => {
  const { forum, talk, sessions } = await givenPublishedTalk()
  const unchanged = await editTalk(sessions, alice, forum.id, talk.id, {
    ...methodsTalk, title: ` ${talk.title} `, abstract: ` ${talk.abstract} `,
    presentationLanguage: '  English  ', expectedEditedAt: null,
  }, now)
  assert.deepEqual(unchanged, { ok: true, value: talk })

  const edited = await editTalk(sessions, alice, forum.id, talk.id, firstEdit, now)
  assert.ok(edited.ok && edited.value.editedAt)
  const secondUnchanged = await editTalk(sessions, alice, forum.id, talk.id, {
    ...editedFields, expectedEditedAt: edited.value.editedAt,
  }, () => new Date('2026-12-21T00:00:00.000Z'))
  assert.deepEqual(secondUnchanged, edited)
})

test('editing just the duration or language creates a public revision', async () => {
  const { forum, talk, sessions, sessionQueries } = await givenPublishedTalk()

  const duration = await editTalk(sessions, alice, forum.id, talk.id, {
    ...methodsTalk, estimatedDurationMinutes: 12, expectedEditedAt: null,
  }, now)
  const revised = { ...talk, estimatedDurationMinutes: 12, editedAt: now().toISOString() }
  assert.deepEqual(duration, { ok: true, value: revised })

  const language = await editTalk(sessions, alice, forum.id, talk.id, {
    ...methodsTalk, estimatedDurationMinutes: 12, presentationLanguage: '  English and français  ',
    expectedEditedAt: revised.editedAt,
  }, now)
  assert.ok(language.ok && language.value.editedAt)
  assert.ok(language.value.editedAt > revised.editedAt)
  assert.deepEqual(language.value, { ...revised, presentationLanguage: 'English and français', editedAt: language.value.editedAt })
  assert.deepEqual((await readSession(sessionQueries, forum.id, talk.id))?.session, language.value)
})

test('successive edits of changed text use distinct revisions and reject a stale editor', async () => {
  const { forum, talk, sessions, sessionQueries } = await givenPublishedTalk()
  const first = await editTalk(sessions, alice, forum.id, talk.id, firstEdit, now)
  assert.ok(first.ok && first.value.editedAt)
  const revisedAbstract = 'Compare sampling methods and explain their limits.'
  const second = await editTalk(sessions, alice, forum.id, talk.id, {
    ...editedFields, abstract: revisedAbstract, expectedEditedAt: first.value.editedAt,
  }, now)
  assert.ok(second.ok && second.value.editedAt)
  assert.ok(second.value.editedAt > first.value.editedAt)

  const stale = await editTalk(sessions, alice, forum.id, talk.id, {
    ...methodsTalk, expectedEditedAt: first.value.editedAt,
  }, now)
  assert.ok(!stale.ok)
  assert.equal(stale.error, 'conflict')
  assert.deepEqual((await readSession(sessionQueries, forum.id, talk.id))?.session, second.value)
})

test('two edits submitted from the same revision preserve the first saved change', async () => {
  const { forum, talk, sessions, sessionQueries } = await givenPublishedTalk()

  const [saved, rejected] = await Promise.all([
    editTalk(sessions, alice, forum.id, talk.id, firstEdit, now),
    editTalk(sessions, alice, forum.id, talk.id, { ...firstEdit, abstract: 'A competing change.' }, now),
  ])

  const revised = { ...talk, ...editedFields, editedAt: now().toISOString() }
  assert.deepEqual(saved, { ok: true, value: revised })
  assert.ok(!rejected.ok)
  assert.equal(rejected.error, 'conflict')
  assert.deepEqual((await readSession(sessionQueries, forum.id, talk.id))?.session, revised)
})
