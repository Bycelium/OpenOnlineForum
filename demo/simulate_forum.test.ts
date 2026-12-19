import assert from 'node:assert/strict'
import test from 'node:test'
import { addParticipants, emptySimulation, organizerId, respondToInvitations, simulationResults } from './simulate_forum.ts'
import { slotAvailability } from '../src/share_availability/calendar.ts'
import { applyForumCommand } from '../src/open_forum/apply_forum_command.ts'
import type { Command, ForumData } from '../src/open_forum/data.ts'
import type { Format } from '../src/open_forum/model.ts'
import type { Room, Slot } from '../src/view_programme/model.ts'
import { checkInterval } from '../src/time.ts'

const now = Date.parse('2027-01-05T08:03:00Z')
const editionId = 'simulation-edition'
const instant = (time: string, day = '2027-01-06') => `${day}T${time}:00.000Z`
const range = (start: string, end: string, day?: string) => ({ start: instant(start, day), end: instant(end, day) })
const forumId = emptySimulation().forums[0].id
const constant = (number: number) => () => number

function randomFrom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1_664_525) + 1_013_904_223) >>> 0
    return seed / 2 ** 32
  }
}

const main: Room = { id: 'main', name: 'Main stage', kind: 'room', formats: ['talk', 'workshop', 'panel'], destination: '' }
const east: Room = { ...main, id: 'east', name: 'East room' }
const slot = (id: string, start = '14:00', end = '14:30', room = main, format: Format = 'talk'): Slot =>
  ({ id, roomId: room.id, format, capacity: 1, ...range(start, end) })

function organize(data: ForumData, command: Command, eventId = editionId, at = now) {
  return applyForumCommand(data, eventId, organizerId, command, at)
}

function publish(data: ForumData, slots: Slot[], eventId = editionId, at = now) {
  const save = (command: Command) => { data = organize(data, command, eventId, at) }
  const day = slots[0].start.slice(0, 10)
  save({ type: 'create-edition', forumId, id: eventId })
  for (const room of [main, east]) save({ type: 'room', room })
  save({ type: 'begin-planning' })
  save({ type: 'draft', round: {
    slots,
    blocks: [
      { id: 'open', kind: 'opening', title: 'Welcome', ...range('13:45', '14:00', day) },
      { id: 'close', kind: 'closing', title: 'Conclusion', ...range('17:00', '17:15', day) },
    ],
  } })
  return organize(data, { type: 'publish', meetingUrl: 'https://example.org/venue' }, eventId, at)
}

function participants() {
  const data = addParticipants(emptySimulation(), now, randomFrom(20))
  return {
    ...data,
    availability: data.availability.map(({ personId }) => ({ personId, ranges: [range('14:00', '17:00')], answered: [range('14:00', '17:00')] })),
  }
}

test('an empty organizer simulation grows in reproducible batches of ten', () => {
  const empty = emptySimulation()
  assert.deepEqual(empty.events, [])
  assert.deepEqual(empty.profiles.map(profile => profile.id), [organizerId])
  const [forum] = empty.forums
  assert.equal(forum.title, 'Forum for Aligned Scientific Incentives')
  assert.deepEqual(forum.sessions, [])

  const first = addParticipants(empty, now, randomFrom(20))
  const second = addParticipants(first, now, randomFrom(33))
  assert.deepEqual(first, addParticipants(empty, now, randomFrom(20)))
  assert.deepEqual(first.profiles, second.profiles.slice(0, 11))
  assert.deepEqual(first.availability, second.availability.slice(0, 10))
  assert.equal(second.profiles.length, 21)
  assert.equal(second.availability.length, 20)
  assert.equal(new Set(second.profiles.map(profile => profile.id)).size, 21)
  assert.equal(new Set(second.profiles.map(profile => profile.name)).size, 21)
  assert.equal(new Set(second.profiles.map(profile => profile.handle)).size, 21)
  const sessions = second.forums[0].sessions
  assert.equal(sessions.length, 20)
  assert.equal(new Set(sessions.map(session => session.title)).size, 20)
  assert.equal(new Set(sessions.map(session => session.ownerId)).size, 20)
  for (const batch of [sessions.slice(0, 10), sessions.slice(10)]) {
    assert.deepEqual(new Set(batch.map(session => session.format)), new Set(['talk', 'panel', 'workshop', 'poster']))
    assert.ok(batch.some(session => session.interested.length > 2))
  }
  for (const session of sessions) {
    assert.ok(session.interested.includes(session.ownerId))
    assert.ok(!session.interested.includes(organizerId))
    assert.equal(new Set(session.interested).size, session.interested.length)
  }
  for (const calendar of second.availability) {
    for (const entry of [...calendar.answered, ...calendar.ranges, ...calendar.tentative ?? []]) {
      checkInterval(entry)
      assert.ok(Date.parse(entry.start) >= now && Date.parse(entry.end) <= Date.parse('2027-02-02T00:00:00Z'))
    }
    for (const entry of [...calendar.ranges, ...calendar.tentative ?? []]) {
      assert.ok(calendar.answered.some(answer => answer.start <= entry.start && entry.end <= answer.end))
    }
  }
  const peak = first.profiles.filter(profile => slotAvailability(first.availability, profile.id, range('14:00', '15:00')) === 'available')
  const scarce = first.profiles.filter(profile => slotAvailability(first.availability, profile.id, range('04:00', '05:00')) === 'available')
  assert.ok(peak.length >= 4)
  assert.ok(scarce.length < peak.length)
})

test('invitation responses fill real capacity and retain the same responders after an extension', () => {
  const published = publish(participants(), [slot('single')])
  const first = respondToInvitations(published, editionId, now, randomFrom(55))
  const before = simulationResults(first, editionId, now)
  assert.equal(before.invited, 10)
  assert.equal(before.responded, 7)
  assert.equal(before.booked, 1)
  assert.ok(before.needRoom > 0)
  assert.ok(before.needTime > 0)
  assert.equal(before.needRoom + before.needTime, 6)

  let extended = organize(first, { type: 'begin-extension' })
  extended = organize(extended, { type: 'draft', round: { slots: [slot('added', '15:00', '15:30')], blocks: [] } })
  extended = organize(extended, { type: 'publish' })
  const next = respondToInvitations(extended, editionId, now, randomFrom(99))
  const after = simulationResults(next, editionId, now)
  assert.equal(after.booked, 2)
  assert.equal(after.responded, 7)
  assert.equal(after.needRoom, before.needRoom - 1)
  assert.equal(after.needTime, before.needTime)
  assert.deepEqual(next.events[0].bookings[0], first.events[0].bookings[0])
  const newlyBooked = next.events[0].bookings[1].sessionId
  assert.ok(first.events[0].slotRequests?.some(request => request.sessionId === newlyBooked))
  assert.deepEqual(next.events[0].slotRequests, first.events[0].slotRequests?.filter(request => request.sessionId !== newlyBooked))
  assert.equal(respondToInvitations(next, editionId, now, randomFrom(123)), next)
})

test('a later edition samples eligible authors afresh and preserves the earlier booking', () => {
  const first = respondToInvitations(publish(participants(), [slot('first')]), editionId, now, constant(0))
  const before = first.events[0]
  const responded = new Set([before.bookings[0].sessionId, ...before.slotRequests!.map(request => request.sessionId)])

  const nextDay = '2027-01-07'
  const later = Date.parse(instant('12:00', nextDay))
  assert.equal(respondToInvitations(first, editionId, later, constant(0)), first)

  const secondId = 'second-edition'
  const nextSlot = { ...slot('second'), ...range('15:00', '15:30', nextDay) }
  const second = respondToInvitations(publish(first, [nextSlot], secondId, later), secondId, later, constant(0.99))
  const summary = simulationResults(second, secondId, later)
  assert.equal(summary.invited, 9)
  assert.equal(summary.responded, 6)
  assert.deepEqual(second.events[0].bookings, before.bookings)
  const event = second.events[1]
  const secondResponses = [...event.bookings.map(booking => booking.sessionId), ...event.slotRequests!.map(request => request.sessionId)]
  assert.ok(secondResponses.some(session => !responded.has(session)))
  assert.ok(!secondResponses.includes(before.bookings[0].sessionId))
})

test('free alternatives avoid audience clashes and a forced overlap reports the shared audience', () => {
  let data = participants()
  const talk = data.forums[0].sessions.find(session => session.format === 'talk')!
  data = {
    ...data,
    availability: data.availability.map(calendar => ({
      ...calendar, ranges: calendar.personId === talk.ownerId ? [range('14:00', '16:30')] : [],
      answered: [range('14:00', '17:00')],
    })),
  }
  data = organize(data, { type: 'forum-interest', forumId, sessionId: talk.id, interested: true })
  data = organize(data, { type: 'forum-submit', forumId, title: 'Organizer workshop', description: 'Discuss ideas.', format: 'workshop', speakerCredits: '' })
  const human = data.forums[0].sessions.at(-1)!
  const withProgramme = (choices: Slot[]) => {
    let published = publish(data, [slot('human', '14:00', '14:45', main, 'workshop'), ...choices])
    published = organize(published, { type: 'book', sessionId: human.id, slotId: 'human' })
    return organize(published, { type: 'request-slots', choice: 'rooms' })
  }
  const parallel = slot('parallel', '14:00', '14:30', east)
  const clear = slot('clear', '16:00', '16:30')
  const result = respondToInvitations(withProgramme([parallel, clear]), editionId, now, constant(0.99))
  assert.deepEqual(result.events[0].bookings, [{ sessionId: human.id, slotId: 'human' }, { sessionId: talk.id, slotId: 'clear' }])
  assert.equal(simulationResults(result, editionId, now).clashes, 0)

  const forced = respondToInvitations(withProgramme([parallel]), editionId, now, constant(0.99))
  const summary = simulationResults(forced, editionId, now)
  assert.equal(summary.booked, 1)
  assert.equal(summary.needRoom, 0)
  assert.equal(summary.clashes, 1)
  assert.deepEqual(summary.clashingPairs, [{ firstTitle: human.title, secondTitle: talk.title, sharedPeople: 1 }])
  assert.ok(forced.events[0].slotRequests?.some(request => request.personId === organizerId && request.choice === 'rooms'))
  assert.ok(!forced.availability.some(calendar => calendar.personId === organizerId))
})

test('a tentative author can confirm an open slot and explicit unavailable answers still block booking', () => {
  const source = participants()
  const talk = source.forums[0].sessions.find(session => session.format === 'talk')!
  const availability = source.availability.map(calendar => ({
    ...calendar, ranges: [], tentative: calendar.personId === talk.ownerId ? [range('14:00', '14:30')] : [],
  }))
  const published = publish({ ...source, availability }, [slot('tentative'), slot('unavailable', '15:00', '15:30')])
  const result = respondToInvitations(published, editionId, now, constant(0.99))
  assert.deepEqual(result.events[0].bookings, [{ sessionId: talk.id, slotId: 'tentative' }])
  assert.equal(slotAvailability(result.availability, talk.ownerId, range('14:00', '14:30')), 'available')
  assert.equal(slotAvailability(result.availability, talk.ownerId, range('15:00', '15:30')), 'unavailable')
  assert.equal(simulationResults(result, editionId, now).needTime, 6)
})

test('a credit matching an author does not block a parallel booking', () => {
  let data = participants()
  const talk = data.forums[0].sessions.find(session => session.format === 'talk')!
  data = {
    ...data,
    availability: data.availability.map(calendar => ({
      ...calendar, ranges: calendar.personId === talk.ownerId ? calendar.ranges : [],
    })),
  }
  data = organize(data, {
    type: 'forum-submit', forumId, title: 'Organizer talk', description: 'Discuss ideas.', format: 'talk', speakerCredits: talk.ownerId,
  })
  const human = data.forums[0].sessions.at(-1)!
  data = publish(data, [slot('main'), slot('parallel', '14:00', '14:30', east)])
  data = organize(data, { type: 'book', sessionId: human.id, slotId: 'main' })
  const result = respondToInvitations(data, editionId, now, constant(0.99))
  assert.deepEqual(result.events[0].bookings, [
    { sessionId: human.id, slotId: 'main' }, { sessionId: talk.id, slotId: 'parallel' },
  ])
  assert.equal(result.events[0].slotRequests?.find(request => request.personId === talk.ownerId), undefined)
})
