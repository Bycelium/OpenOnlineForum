import assert from 'node:assert/strict'
import test from 'node:test'
import { applyForumCommand, booking, forumData, slot } from '../../tests/fixtures/forum.ts'

test('only the panel owner can announce credits, including live and without changing bookings', () => {
  const event = booking()
  const initial = forumData({ ...event, published: { ...event.published, slots: [
    slot('panel', 'main', '15:00', '16:00', 'panel'), slot('parallel', 'east'),
  ] } })
  const [forum] = initial.forums
  const submitted = applyForumCommand(initial, null, 'amy', {
    type: 'forum-submit', forumId: forum.id, title: 'A panel', description: 'Panel abstract',
    format: 'panel', panelSpeakers: 'later', speakerCredits: '',
  })
  const panel = submitted.forums[0].sessions.at(-1)!
  const claim = { type: 'book', sessionId: panel.id, slotId: 'panel' } as const
  const first = applyForumCommand(submitted, event.id, 'amy', claim)
  const later = { ...first.events[0], id: 'later', sessions: [], sessionIds: [], bookings: [] }
  const withLater = { ...first, forums: [{ ...first.forums[0], editionIds: [event.id, later.id] }], events: [...first.events, later] }
  assert.throws(() => applyForumCommand(withLater, later.id, 'amy', claim), /another edition/)
  const conflicting = applyForumCommand(withLater, later.id, 'ben', { type: 'book', sessionId: 'b', slotId: 'parallel' })
  const live = { ...conflicting, events: conflicting.events.map(event => ({ ...event, phase: 'live' as const })) }
  const confirm = (actorId: string, speakerCredits: string, sessionId = panel.id, data = live) => applyForumCommand(data, null, actorId, {
    type: 'forum-confirm-panel-speakers', forumId: forum.id, sessionId, speakerCredits,
  })
  assert.throws(() => confirm('organizer', 'Clara'), /Only the panel organizer/)
  assert.throws(() => confirm('amy', 'Clara', 'a'), /awaiting a speaker announcement/)
  assert.throws(() => confirm('amy', '  '), /at least one/)
  assert.throws(() => confirm('amy', 'Clara\nBen'), /one line/)
  assert.deepEqual(live.forums[0].sessions.at(-1), panel)

  const announced = confirm('amy', '  ben and a guest without a profile  ')
  const publicPanel = announced.forums[0].sessions.at(-1)!
  assert.equal(publicPanel.panelSpeakers, undefined)
  assert.equal(publicPanel.speakerCredits, 'ben and a guest without a profile')
  assert.ok(announced.events[0].sessions.includes(publicPanel))
  assert.ok(!announced.events[1].sessions.includes(publicPanel))
  assert.deepEqual(announced.events.map(({ sessions, ...event }) => event), live.events.map(({ sessions, ...event }) => event))
  assert.throws(() => confirm('amy', 'Ben', panel.id, announced), /awaiting a speaker announcement/)
})
