import assert from 'node:assert/strict'
import test from 'node:test'
import { applyForumCommand, booking, fixtureNow, forumData, gathering } from '../../tests/fixtures/forum.ts'
import { programmeOpening } from '../plan_edition/label_edition.ts'

test('signed-in participants discuss an edition from publication until its programme ends', () => {
  const edition = booking()
  const other = { ...gathering(), id: 'another' }
  const initial = forumData(edition, other)
  const command = { type: 'edition-comment', text: '  Please share the recording.  ' } as const
  const open = programmeOpening(edition.published)!
  const end = Date.parse(edition.published.blocks[1].end)

  assert.throws(() => applyForumCommand(initial, edition.id, null, command), /Sign in/)
  assert.throws(() => applyForumCommand(initial, edition.id, 'unknown', command), /Sign in/)
  assert.throws(() => applyForumCommand(initial, other.id, 'amy', command), /Publish the programme/)
  assert.throws(() => applyForumCommand(initial, edition.id, 'amy', { ...command, text: '  ' }), /Enter a comment/)
  const confirmed = applyForumCommand(initial, edition.id, 'amy', command)
  const first = confirmed.events[0].comments?.[0]
  assert.ok(first?.id)
  assert.equal(first.personId, 'amy')
  assert.equal(first.text, 'Please share the recording.')
  assert.equal(first.createdAt, new Date(fixtureNow).toISOString())
  assert.equal(initial.events[0].comments, undefined)
  assert.deepEqual(confirmed.events[1], initial.events[1])
  assert.deepEqual(confirmed.forums, initial.forums)

  const live = applyForumCommand(confirmed, edition.id, 'ben', { ...command, text: 'I can record the workshop.' }, open)
  assert.deepEqual(live.events[0].comments?.map(comment => comment.personId), ['amy', 'ben'])
  assert.notEqual(live.events[0].comments?.[1].id, first.id)
  assert.throws(() => applyForumCommand(live, edition.id, 'amy', command, end), /read-only/)
  assert.deepEqual(live.events[0].comments?.[0], first)
})
