import assert from 'node:assert/strict'
import test from 'node:test'
import { waitingProposals as findWaiting } from '../open_forum/project_sessions.ts'
import { applyForumCommand, booking, fixtureNow, forumData, gathering } from '../../tests/fixtures/forum.ts'

const waitingProposals: typeof findWaiting = (forum, events, now = fixtureNow) => findWaiting(forum, events, now)

test('signed-in profiles start and own independent undated drafts', () => {
  const original = forumData(booking(), { ...gathering(), id: 'other' })
  const create = { type: 'create-edition', forumId: 'forum-forum', id: 'next' } as const
  assert.throws(() => applyForumCommand(original, null, null, create), /Sign in/)
  assert.throws(() => applyForumCommand(original, null, 'unknown', create), /Sign in/)
  const [forum] = original.forums
  assert.deepEqual(forum.editionIds, ['forum'])
  const next = applyForumCommand(original, null, 'amy', create)
  assert.throws(() => applyForumCommand(next, null, 'ben', create), /already exists/)
  assert.deepEqual(next.forums[0].editionIds, ['forum', 'next'])
  assert.deepEqual(next.events[0], original.events[0])
  assert.deepEqual(next.events[1], original.events[1])
  const edition = next.events[2]
  assert.deepEqual(edition.organizerIds, ['amy'])
  assert.equal(edition.planningStart, undefined)
  assert.equal('title' in edition, false)
  assert.equal('description' in edition, false)
  assert.throws(() => applyForumCommand(next, edition.id, 'organizer', { type: 'begin-planning' }), /organizer/)
  const dated = applyForumCommand(next, edition.id, 'amy', { type: 'begin-planning', planningStart: '2026-11-24T12:15:00+03:00' }).events[2]
  assert.equal(dated.phase, 'planning')
  assert.equal(dated.planningStart, '2026-11-24T09:15:00.000Z')
  assert.throws(() => applyForumCommand(next, edition.id, 'amy', { type: 'begin-planning', planningStart: '2026-11-24T12:15' }), /planning date/)
  const anotherDraft = applyForumCommand(next, null, 'ben', { ...create, id: 'future' })
  assert.deepEqual(anotherDraft.events[3].organizerIds, ['ben'])
  assert.equal(edition.phase, 'gathering')
  assert.deepEqual([edition.rooms, edition.bookings, edition.sessions], [[], [], []])
  assert.deepEqual(edition.published, { slots: [], blocks: [] })
  assert.deepEqual(waitingProposals(next.forums[0], next.events), waitingProposals(forum, original.events))

  const noEditions = { ...original, events: [], forums: [{ ...forum, editionIds: [] }] }
  const first = applyForumCommand(noEditions, null, 'organizer', { ...create, id: 'first-edition' })
  assert.deepEqual(first.forums[0].editionIds, ['first-edition'])
  assert.equal(first.events[0].sessions.length, 0)
})
