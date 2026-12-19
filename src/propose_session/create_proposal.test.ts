import assert from 'node:assert/strict'
import test from 'node:test'
import { sessionBookings, sessionStatus } from '../claim_slot/check_booking.ts'
import { applyForumCommand, booking, forumData, gathering, instant } from '../../tests/fixtures/forum.ts'

test('only panels can defer speaker announcements and deferred proposals carry no credits', () => {
  const original = forumData(gathering())
  const draft = { type: 'forum-submit', forumId: 'forum-forum', title: 'A panel', description: 'Panel abstract',
    format: 'panel', speakerCredits: '' } as const
  const submit = (fields: Record<string, unknown>) => applyForumCommand(original, null, 'amy', { ...draft, ...fields })
  for (const panelSpeakers of ['undecided', 'later'] as const) {
    const saved = submit({ panelSpeakers, speakerCredits: '  ' }).forums[0].sessions.at(-1)!
    assert.equal(saved.panelSpeakers, panelSpeakers)
    assert.equal(saved.ownerId, 'amy')
    assert.equal(saved.speakerCredits, '')
  }
  assert.throws(() => submit({ format: 'talk', panelSpeakers: 'later' }), /panel speaker status/)
  assert.throws(() => submit({ panelSpeakers: 'hidden' }), /panel speaker status/)
  assert.throws(() => submit({ panelSpeakers: 'later', speakerCredits: 'Ben' }), /when you announce/)
  assert.throws(() => submit({ speakerCredits: 'Ben\nAn external guest' }), /one line/)
  assert.throws(() => submit({ speakerCredits: 'Ben\u2028An external guest' }), /one line/)
  const confirmed = submit({ speakerCredits: '  ben, Data Methods Collective  ' }).forums[0].sessions.at(-1)!
  assert.equal(confirmed.panelSpeakers, undefined)
  assert.equal(confirmed.speakerCredits, 'ben, Data Methods Collective')
})

test('offering a rerun keeps the completed run and starts a separate linked proposal', () => {
  const event = booking()
  event.sessions[0].interested = ['ben']
  event.sessions[0].comments = [{ id: 'original-comment', personId: 'ben', text: 'Hello', createdAt: instant('13:00') }]
  const planned = applyForumCommand(forumData(event), event.id, 'amy', { type: 'book', sessionId: 'a', slotId: 'first' })
  const forumId = planned.forums[0].id
  const endedAt = Date.parse(event.published.slots[0].end)
  const rerun = {
    type: 'offer-rerun', forumId, sessionId: 'a', title: 'Follow-up', description: 'New abstract', format: 'panel', speakerCredits: 'Clara',
  } as const
  assert.throws(() => applyForumCommand(planned, null, 'ben', rerun, endedAt), /Only the proposal author/)
  assert.throws(() => applyForumCommand(planned, null, 'amy', rerun, endedAt - 1), /after the session has taken place/)

  const offered = applyForumCommand(planned, null, 'amy', rerun, endedAt)
  const newProposal = offered.forums[0].sessions.at(-1)!
  assert.equal(newProposal.rerunOf, 'a')
  assert.equal(newProposal.title, rerun.title)
  assert.equal(newProposal.format, rerun.format)
  assert.equal(newProposal.speakerCredits, rerun.speakerCredits)
  assert.deepEqual(newProposal.interested, ['amy'])
  assert.deepEqual(newProposal.comments, [])
  assert.deepEqual(offered.events, planned.events)
  assert.equal(sessionStatus(sessionBookings(offered.events, newProposal.id), endedAt), 'Unplanned')
  assert.equal(sessionStatus(sessionBookings(offered.events, 'a'), endedAt), 'Past')
  assert.throws(() => applyForumCommand(offered, null, 'amy', rerun, endedAt), /already been offered/)
  assert.throws(() => applyForumCommand(offered, null, 'amy', {
    type: 'mark-missed', forumId, editionId: event.id, sessionId: 'a', slotId: 'first',
  }, endedAt), /already been offered/)
})
