import assert from 'node:assert/strict'
import test from 'node:test'
import type { ForumData } from '../open_forum/data.ts'
import { forumAvailabilityParticipants, waitingProposals as findWaiting, withForumSessions } from '../open_forum/project_sessions.ts'
import type { EventCommand } from '../view_programme/model.ts'
import { activeBooking, sessionBookings, sessionStatus } from './check_booking.ts'
import { applyForumCommand, booking, bookingProblem, firstRound, fixtureNow, forumData, gathering, range, session } from '../../tests/fixtures/forum.ts'

const waitingProposals: typeof findWaiting = (forum, events, now = fixtureNow) => findWaiting(forum, events, now)

test('the first successful claim creates edition membership and release restores the waiting proposal', () => {
  const original = forumData(booking(), { ...booking(), id: 'unrelated', sessions: [session('foreign', 'amy')] })
  const wait = (data: ForumData) => waitingProposals(data.forums[0], data.events).map(proposal => proposal.id)
  const claim = { type: 'book', sessionId: 'a', slotId: 'first', unplannedOnly: true } as const
  const run = (data: ForumData, actorId: string | null, command: EventCommand) => applyForumCommand(data, 'forum', actorId, command)
  const before = structuredClone(original)
  assert.deepEqual(wait(original), ['a', 'b', 'c'])
  assert.deepEqual(original.events[0].sessionIds, [])
  const preview = withForumSessions(original.events[0], original.forums[0])
  assert.equal(bookingProblem(preview, 'amy', 'a', 'first'), null)
  assert.deepEqual(preview.sessionIds, [])
  assert.throws(() => run(original, null, claim), /Sign in/)
  assert.throws(() => run(original, 'ben', claim), /owner/)
  assert.throws(() => run(original, 'amy', { ...claim, sessionId: 'foreign' }), /owner/)
  assert.throws(() => run(original, 'amy', { ...claim, slotId: 'posters' }), /format/)
  assert.deepEqual(original, before)

  const booked = run(original, 'amy', claim)
  assert.deepEqual(booked.events[0].bookings, [{ sessionId: 'a', slotId: 'first' }])
  assert.deepEqual(booked.events[0].sessionIds, ['a'])
  assert.deepEqual(booked.events[0].sessions, [booked.forums[0].sessions[0]])
  assert.deepEqual(wait(booked), ['b', 'c'])
  assert.deepEqual(booked.events[1], original.events[1])
  assert.throws(() => run(booked, 'ben', { ...claim, sessionId: 'b' }), /full/)
  assert.throws(() => run(booked, 'amy', { ...claim, slotId: 'second' }), /already has a slot/)
  const released = run(booked, 'amy', { type: 'release', sessionId: 'a' })
  assert.deepEqual(released, original)
})

test('an ended booking leaves the audience cohort and can return to the backlog only when the owner marks it missed', () => {
  const event = booking()
  const dayAfter = (instant: string) => new Date(Date.parse(instant) + 24 * 60 * 60 * 1_000).toISOString()
  const round = firstRound()
  const next = { ...gathering(), id: 'next', phase: 'planning' as const, draft: {
    slots: round.slots.map(item => ({ ...item, start: dayAfter(item.start), end: dayAfter(item.end) })),
    blocks: round.blocks.map(item => ({ ...item, start: dayAfter(item.start), end: dayAfter(item.end) })),
  }, sessions: [], sessionIds: [] }
  event.sessions[0].interested = ['clara', 'dia']
  event.sessions[1].interested = ['dia']
  const initial = forumData(event)
  initial.events.push(next)
  initial.forums[0].editionIds.push(next.id)
  const claim = { type: 'book', sessionId: 'a', slotId: 'first', unplannedOnly: true } as const
  const planned = applyForumCommand(initial, event.id, 'amy', claim)
  const forum = planned.forums[0]
  const endedAt = Date.parse(event.published.slots[0].end)
  const programmeEnd = Date.parse(event.published.blocks[1].end)
  const publishNext = (data: ForumData) => applyForumCommand(data, next.id, 'organizer',
    { type: 'publish', meetingUrl: 'https://example.org/next' }, programmeEnd)
  const status = (data: ForumData, now: number) => sessionStatus(sessionBookings(data.events, 'a'), now)
  const audience = (data: ForumData, now: number) => forumAvailabilityParticipants(data.forums[0], data.events, now)
  const missed = { type: 'mark-missed', forumId: forum.id, editionId: event.id, sessionId: 'a', slotId: 'first' } as const

  assert.equal(status(planned, endedAt - 1), 'Planned')
  assert.equal(status(planned, endedAt), 'Past')
  assert.deepEqual(audience(planned, endedAt - 1), ['clara', 'dia', 'amy', 'ben'])
  assert.deepEqual(audience(planned, endedAt), ['dia', 'ben', 'clara'])
  assert.throws(() => applyForumCommand(planned, null, 'amy', missed, endedAt - 1), /Only an ended booking/)
  assert.throws(() => applyForumCommand(planned, null, 'ben', missed, endedAt), /Only the proposal author/)
  assert.throws(() => applyForumCommand(planned, event.id, 'amy', { type: 'release', sessionId: 'a' }, endedAt), /opened/)
  assert.throws(() => applyForumCommand(publishNext(planned), next.id, 'amy', { ...claim, slotId: 'second' }, programmeEnd), /Offer a rerun/)
  assert.deepEqual(waitingProposals(forum, planned.events, endedAt).map(session => session.id), ['b', 'c'])

  const unplanned = applyForumCommand(planned, null, 'amy', missed, endedAt)
  const historical = { sessionId: 'a', slotId: 'first', missed: true } as const
  assert.equal(applyForumCommand(unplanned, null, 'amy', missed, endedAt), unplanned)
  assert.deepEqual(unplanned.events[0].bookings, [historical])
  assert.deepEqual(unplanned.events[0].published, planned.events[0].published)
  assert.equal(status(unplanned, endedAt), 'Unplanned')
  assert.deepEqual(waitingProposals(forum, unplanned.events, endedAt).map(session => session.id), ['a', 'b', 'c'])
  assert.deepEqual(audience(unplanned, endedAt), ['clara', 'dia', 'amy', 'ben'])

  const rebooked = applyForumCommand(publishNext(unplanned), next.id, 'amy', { ...claim, slotId: 'second' }, programmeEnd)
  const current = { sessionId: 'a', slotId: 'second' }
  assert.equal(status(rebooked, programmeEnd), 'Planned')
  assert.deepEqual(rebooked.events[0].bookings, [historical])
  assert.deepEqual(rebooked.events[0].sessionIds, ['a'])
  assert.deepEqual(rebooked.events[1].bookings, [current])
  assert.deepEqual(rebooked.events[1].sessionIds, ['a'])
  assert.deepEqual(activeBooking(rebooked.events[1], 'a', programmeEnd), current)
  assert.deepEqual(rebooked.forums[0].sessions[0].interested, ['clara', 'dia', 'amy'])
  const released = applyForumCommand(rebooked, next.id, 'amy', { type: 'release', sessionId: 'a' }, programmeEnd)
  assert.deepEqual(released.events[0].bookings, [historical])
  assert.equal(status(released, programmeEnd), 'Unplanned')
})
