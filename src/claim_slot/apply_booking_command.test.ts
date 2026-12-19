import assert from 'node:assert/strict'
import test from 'node:test'
import type { ForumData } from '../open_forum/data.ts'
import type { EventCommand, SlotRequestChoice } from '../view_programme/model.ts'
import { applyCommand, applyForumCommand, audienceForSlot, booking, bookingProblem, forumData, range, session } from '../../tests/fixtures/forum.ts'

test('participants can change one edition-specific slot request and claiming clears a proposal request', () => {
  const original = forumData(booking(), { ...booking(), id: 'unrelated', sessions: [session('foreign', 'amy')] })
  const vote = (data: ForumData, actorId: string | null, choice: SlotRequestChoice | null, sessionId?: string, editionId = 'forum') =>
    applyForumCommand(data, editionId, actorId, { type: 'request-slots', choice, sessionId })
  assert.throws(() => vote(original, null, 'time'), /Sign in/)
  assert.throws(() => vote(original, 'unknown', 'time'), /Sign in/)
  assert.throws(() => vote(original, 'amy', 'time', 'foreign'), /this forum/)
  assert.throws(() => vote(original, 'ben', 'time', 'a'), /owner/)
  for (const phase of ['gathering', 'planning', 'live'] as const) {
    assert.throws(() => vote(forumData({ ...booking(), phase }), 'amy', 'rooms'), /phase/)
  }

  let voted = vote(original, 'amy', 'rooms', 'a')
  assert.equal(voted.events[0].phase, 'booking')
  assert.deepEqual(voted.events[0].sessionIds, [])
  assert.deepEqual(voted.events[0].slotRequests, [{ personId: 'amy', choice: 'rooms', sessionId: 'a' }])
  voted = vote(voted, 'amy', 'time', 'a')
  voted = vote(voted, 'dia', 'rooms')
  voted = vote(voted, 'amy', 'time', undefined, 'unrelated')
  assert.deepEqual(voted.events[0].slotRequests, [{ personId: 'amy', choice: 'time', sessionId: 'a' }, { personId: 'dia', choice: 'rooms' }])
  assert.deepEqual(voted.events[1].slotRequests, [{ personId: 'amy', choice: 'time' }])
  assert.deepEqual(vote(voted, 'amy', null).events[0].slotRequests, [{ personId: 'dia', choice: 'rooms' }])
  voted = applyForumCommand(voted, 'forum', 'organizer', { type: 'begin-extension' })
  voted = vote(voted, 'dia', 'time')
  assert.equal(voted.events[0].phase, 'extension')
  assert.throws(() => applyForumCommand(voted, 'forum', 'amy', { type: 'book', sessionId: 'a', slotId: 'posters' }), /format/)
  assert.deepEqual(voted.events[0].slotRequests, [{ personId: 'amy', choice: 'time', sessionId: 'a' }, { personId: 'dia', choice: 'time' }])
  const claimed = applyForumCommand(voted, 'forum', 'amy', { type: 'book', sessionId: 'a', slotId: 'first' })
  assert.deepEqual(claimed.events[0].slotRequests, [{ personId: 'dia', choice: 'time' }])
  assert.deepEqual(claimed.events[1], voted.events[1])
  assert.throws(() => vote(claimed, 'amy', 'time', 'a'), /Only unplanned sessions/)
})

test('booking enforces ownership, published capacity and owner overlap, including atomic moves', () => {
  let event = booking()
  event.sessions[0].speakerCredits = 'clara'
  event = applyCommand(event, 'amy', { type: 'book', sessionId: 'a', slotId: 'first' })
  assert.equal(bookingProblem(event, 'clara', 'c', 'second'), null)
  const sameOwner = { ...event, sessions: event.sessions.map(item => item.id === 'c' ? { ...item, ownerId: 'amy' } : item) }
  assert.match(bookingProblem(sameOwner, 'amy', 'c', 'second')!, /already booked/)
  assert.match(bookingProblem(event, 'ben', 'b', 'first')!, /full/)
  assert.match(bookingProblem(event, 'ben', 'a', 'second')!, /owner/)
  assert.match(bookingProblem(event, 'amy', 'a', 'posters')!, /format/)
  event = applyCommand(event, 'amy', { type: 'book', sessionId: 'a', slotId: 'second' })
  event = applyCommand(event, 'ben', { type: 'book', sessionId: 'b', slotId: 'first' })
  assert.throws(() => applyCommand(event, 'amy', { type: 'book', sessionId: 'a', slotId: 'first' }), /full/)
  assert.equal(event.bookings.find(b => b.sessionId === 'a')!.slotId, 'second')
  assert.throws(() => applyCommand(event, 'organizer', { type: 'release', sessionId: 'a' }), /owner/)
  event = applyCommand(event, 'amy', { type: 'release', sessionId: 'a' })
  assert.equal(event.bookings.length, 1)
})

test('an unplanned-only claim cannot move a session booked since the choice was displayed', () => {
  const event = booking()
  const first = applyCommand(event, 'amy', { type: 'book', sessionId: 'a', slotId: 'first', unplannedOnly: true })
  assert.throws(() => applyCommand(first, 'amy', {
    type: 'book', sessionId: 'a', slotId: 'second', unplannedOnly: true,
  }), /already has a slot/)
  assert.deepEqual(first.bookings, [{ sessionId: 'a', slotId: 'first' }])

  const moved = applyCommand(first, 'amy', { type: 'book', sessionId: 'a', slotId: 'second' })
  assert.deepEqual(moved.bookings, [{ sessionId: 'a', slotId: 'second' }])
})

test('only the owner can set a swap signal for the current booking while booking is open', () => {
  const run = (data: ForumData, actorId: string | null, command: EventCommand) => applyForumCommand(data, 'forum', actorId, command)
  const claim = { type: 'book', sessionId: 'a', slotId: 'first' } as const
  const setSwap = { type: 'set-swap', sessionId: 'a', slotId: 'first', open: true } as const
  const original = forumData(booking())
  const booked = run(original, 'amy', claim)
  assert.throws(() => run(original, 'amy', setSwap), /booking changed/)
  assert.throws(() => run(booked, null, setSwap), /Sign in/)
  assert.throws(() => run(booked, 'ben', setSwap), /Only the owner/)
  assert.throws(() => run(booked, 'organizer', setSwap), /Only the owner/)

  const advertised = run(booked, 'amy', setSwap)
  assert.deepEqual(advertised.events[0].bookings, [{ sessionId: 'a', slotId: 'first', openToSwap: true }])
  assert.deepEqual(advertised.forums, booked.forums)
  assert.deepEqual(run(advertised, 'amy', claim).events[0].bookings, advertised.events[0].bookings)
  const extending = run(advertised, 'organizer', { type: 'begin-extension' })
  const withdrawn = run(extending, 'amy', { ...setSwap, open: false })
  assert.equal(withdrawn.events[0].bookings[0].openToSwap, false)
  assert.equal(extending.events[0].bookings[0].openToSwap, true)
  assert.throws(() => run({ ...advertised, events: [{ ...advertised.events[0], phase: 'live' }] }, 'amy', setSwap), /phase/)

  const moved = run(advertised, 'amy', { ...claim, slotId: 'second' })
  assert.deepEqual(moved.events[0].bookings, [{ sessionId: 'a', slotId: 'second' }])
  assert.throws(() => run(moved, 'amy', setSwap), /booking changed/)
  const released = run(advertised, 'amy', { type: 'release', sessionId: 'a' })
  assert.deepEqual(released.events[0].bookings, [])
  assert.deepEqual(run(released, 'amy', claim).events[0].bookings, [{ sessionId: 'a', slotId: 'first' }])
})

test('poster capacity counts claims and shared audience is unique across parallel sessions', () => {
  let event = booking()
  for (const id of ['dan', 'eve', 'fay']) event.sessions.push(session(id, id, 'poster'))
  for (const id of ['dan', 'eve']) event = applyCommand(event, id, { type: 'book', sessionId: id, slotId: 'posters' })
  assert.match(bookingProblem(event, 'fay', 'fay', 'posters')!, /full/)
  for (const [id, people] of [['a', ['kim', 'lee']], ['dan', ['kim', 'amy']], ['eve', ['kim', 'lee', 'amy']]] as const) {
    event.sessions.find(item => item.id === id)!.interested.push(...people)
  }
  const period = range('15:00', '16:00')
  const result = audienceForSlot(event, [{ personId: 'amy', ranges: [period], answered: [period] }], 'a', 'first')
  assert.equal(result.full, 1)
  assert.equal(result.unknown, 2)
  assert.equal(result.clashing, 3)
  assert.deepEqual(result.conflicts, [{ sessionId: 'dan', title: 'dan', count: 2 }, { sessionId: 'eve', title: 'eve', count: 3 }])

  event = applyCommand(event, 'amy', { type: 'book', sessionId: 'a', slotId: 'first' })
  const posterAudience = audienceForSlot(event, [], 'dan', 'posters')
  assert.equal(posterAudience.clashing, 2)
  assert.deepEqual(posterAudience.conflicts, [{ sessionId: 'a', title: 'a', count: 2 }])
})
