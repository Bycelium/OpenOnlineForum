import assert from 'node:assert/strict'
import test from 'node:test'
import { applyCommand, applyForumCommand, audienceForSlot, availabilityForInterval, availabilityParticipants, bookingProblem } from '../src/core/actions.ts'
import { forumsFromEvents, waitingProposals } from '../src/core/forumPlanning.ts'
import type { EventCommand, ForumCommand, ForumData, ForumEvent, Format, Interval, Round, Session, Slot } from '../src/core/model.ts'
import { checkInterval, overlaps, parseUtcDateRange, parseUtcDateTime, resolveWallTime, wallTime } from '../src/core/time.ts'
import { seed } from '../src/data/seed.ts'

const instant = (time: string, day = '14') => `2026-11-${day}T${time}:00.000Z`
const range = (from: string, until: string, day?: string): Interval =>
  ({ start: instant(from, day), end: instant(until, day) })
const slot = (id: string, roomId = 'main', start = '15:00', end = '16:00', format: Format = 'talk'): Slot =>
  ({ id, roomId, format, capacity: format === 'poster' ? 2 : 1, ...range(start, end) })
const session = (id: string, ownerId: string, format: Format = 'talk'): Session =>
  ({ id, ownerId, format, title: id, description: 'Session description', speakers: [], interested: [], comments: [] })
const firstRound = (): Round => ({
  blocks: [
    { id: 'open', kind: 'opening', title: 'Welcome', ...range('14:45', '15:00') },
    { id: 'close', kind: 'closing', title: 'Conclusion', ...range('16:00', '16:15') },
  ],
  slots: [slot('first'), slot('second', 'east'), slot('posters', 'hall', '15:00', '16:00', 'poster')],
})
function gathering(): ForumEvent {
  return {
    id: 'forum', title: 'Forum', description: '', organizerIds: ['organizer'],
    meetingUrl: '', phase: 'gathering',
    windows: [{ id: 'saturday', label: 'Saturday', ...range('14:00', '18:00') }],
    availabilityRespondents: [], sessionIds: ['a', 'b', 'c'], sessions: [session('a', 'amy'), session('b', 'ben'), session('c', 'clara')],
    rooms: [
      { id: 'main', name: 'Main', kind: 'room', formats: ['talk', 'panel'], destination: '' },
      { id: 'east', name: 'East', kind: 'room', formats: ['talk'], destination: '' },
      { id: 'hall', name: 'Poster hall', kind: 'poster-hall', formats: ['poster'], destination: '' },
    ],
    published: { slots: [], blocks: [] }, draft: { slots: [], blocks: [] }, bookings: [],
  }
}
const organize = (event: ForumEvent, command: EventCommand) => applyCommand(event, 'organizer', command)
function booking(): ForumEvent {
  const planning = organize(gathering(), { type: 'begin-planning' })
  const draft = organize(planning, { type: 'draft', round: firstRound() })
  return organize(draft, { type: 'publish' })
}

test('inclusive UTC dates cover a whole period while programme items keep exact times', () => {
  assert.deepEqual(parseUtcDateRange('2028-02-29', '2028-02-29'), {
    start: '2028-02-29T00:00:00.000Z', end: '2028-03-01T00:00:00.000Z',
  })
  assert.equal(parseUtcDateRange('2027-02-29', '2027-03-01'), null)
  assert.equal(parseUtcDateRange('2027-01-18', '2027-01-11'), null)
  const period = { id: 'dates', label: 'Mid-November', dateOnly: true as const,
    ...parseUtcDateRange('2026-11-12', '2026-11-14')! }
  const withPeriod = organize(gathering(), { type: 'window', window: period })
  assert.deepEqual(withPeriod.windows.at(-1), period)
  assert.throws(() => organize(withPeriod, { type: 'window', window: { ...period, end: instant('18:00') } }), /whole UTC dates/)

  const planning = organize(withPeriod, { type: 'begin-planning' })
  const item = slot('inside-period', 'main', '06:15', '06:30')
  assert.deepEqual(organize(planning, { type: 'draft', round: { slots: [item], blocks: [] } }).draft.slots, [item])
  const outside = { ...item, ...range('06:15', '06:30', '15') }
  assert.throws(() => organize(planning, { type: 'draft', round: { slots: [outside], blocks: [] } }), /window/)
})

test('participant commands bind ownership, interest and discussion to the current identity', () => {
  const original = forumData(gathering())
  const run = (data: ForumData, actorId: string | null, command: ForumCommand) => applyForumCommand(data, null, actorId, command)
  const submit: ForumCommand = { type: 'forum-submit', forumId: 'forum-forum', title: '  Open maps ', description: 'Field notes', format: 'workshop',
    speakers: ['amy', 'ben', 'ben'] }
  assert.throws(() => run(original, null, submit), /Sign in/)
  const submitted = run(original, 'amy', submit)
  const added = submitted.forums[0].sessions.at(-1)!
  assert.equal(added.title, 'Open maps')
  assert.equal(added.ownerId, 'amy')
  assert.deepEqual(added.speakers, ['ben'])
  assert.equal(original.forums[0].sessions.length, 3)
  assert.equal(submitted.events[0].sessions.length, 3)
  const cmd = { type: 'forum-interest', forumId: 'forum-forum', sessionId: added.id } as const
  const interested = run(submitted, 'clara', cmd)
  assert.deepEqual(interested.forums[0].sessions.at(-1)!.interested, ['clara'])
  assert.deepEqual(run(interested, 'clara', cmd).forums[0].sessions.at(-1)!.interested, [])
  const discussed = run(interested, 'ben', { type: 'forum-comment', forumId: 'forum-forum', sessionId: added.id, text: '   Count me in   ' })
  assert.equal(discussed.forums[0].sessions.at(-1)!.comments[0].personId, 'ben')
  assert.equal(discussed.forums[0].sessions.at(-1)!.comments[0].text, 'Count me in')
  assert.throws(() => applyCommand(original.events[0], 'amy', { type: 'begin-planning' }), /organizer/)
  assert.throws(() => run(original, 'amy', { type: 'forum-comment', forumId: 'forum-forum', sessionId: 'foreign', text: 'hello' }), /forum/)
})

function forumData(...events: ForumEvent[]): ForumData {
  return forumsFromEvents({
    events, availability: [],
    profiles: ['amy', 'ben', 'clara', 'dia', 'organizer'].map(id => ({ id, name: id, handle: `${id}.test` })),
  })
}

test('forum organizers start independent editions manually, and owners opt in from the permanent backlog', () => {
  const original = forumData(booking(), { ...gathering(), id: 'other' })
  const target = { type: 'set-session-target', forumId: 'forum-forum', target: 1 } as const
  const create = { type: 'create-edition', forumId: 'forum-forum', id: 'next', title: 'Next edition' } as const
  assert.throws(() => applyForumCommand(original, null, 'amy', target), /organizer/)
  assert.throws(() => applyForumCommand(original, null, 'amy', create), /organizer/)
  assert.throws(() => applyForumCommand(original, null, 'organizer', { ...target, target: 1.5 }), /whole number/)
  assert.equal(waitingProposals(original.forums[0], original.events).length, 0)
  assert.deepEqual(applyForumCommand(original, null, 'organizer', create).forums[0].editionIds, ['forum', 'next'])

  const configured = applyForumCommand(original, null, 'organizer', target)
  const submitted = applyForumCommand(configured, null, 'amy', {
    type: 'forum-submit', forumId: 'forum-forum', title: 'A waiting proposal', description: 'Field notes', format: 'panel', speakers: [],
  })
  const [forum] = submitted.forums
  assert.equal(waitingProposals(forum, submitted.events).length, forum.sessionTarget)
  assert.deepEqual(forum.editionIds, ['forum'])
  const next = applyForumCommand(submitted, null, 'organizer', create)
  assert.deepEqual(next.forums[0].editionIds, ['forum', 'next'])
  assert.deepEqual(next.events[0], original.events[0])
  assert.deepEqual(next.events[1], original.events[1])
  const edition = next.events[2]
  assert.equal(edition.phase, 'gathering')
  assert.deepEqual([edition.windows, edition.rooms, edition.bookings, edition.sessions], [[], [], [], []])
  assert.deepEqual(edition.published, { slots: [], blocks: [] })
  const waiting = waitingProposals(next.forums[0], next.events)[0]
  const enroll = { type: 'enroll-session', forumId: forum.id, editionId: edition.id, sessionId: waiting.id } as const
  assert.throws(() => applyForumCommand(next, null, 'organizer', enroll), /owner/)
  assert.throws(() => applyForumCommand(next, null, 'amy', { ...enroll, editionId: 'other' }), /edition of this forum/)

  const enrolled = applyForumCommand(next, null, 'amy', enroll)
  assert.deepEqual(enrolled.events[2].sessionIds, [waiting.id])
  assert.deepEqual(waitingProposals(enrolled.forums[0], enrolled.events), [])
  assert.equal(enrolled.events[2].bookings.length, 0)
  assert.throws(() => applyForumCommand(enrolled, null, 'amy', enroll), /already/)
  const reused = applyForumCommand(enrolled, null, 'amy', { ...enroll, sessionId: 'a' })
  const edited = applyForumCommand(reused, null, 'ben', { type: 'forum-comment', forumId: forum.id, sessionId: 'a', text: 'Proposal history' })
  assert.equal(edited.forums[0].sessions.find(item => item.id === 'a')?.comments.length, 1)
  assert.equal(edited.events[0].sessions.find(item => item.id === 'a')?.comments.length, 1)
  assert.equal(edited.events[2].sessions.find(item => item.id === 'a')?.comments.length, 1)
  assert.equal(edited.events[1].sessions.find(item => item.id === 'a')?.comments.length, 0)
  const booked = applyForumCommand(edited, 'forum', 'amy', { type: 'book', sessionId: 'a', slotId: 'first' })
  assert.deepEqual(booked.events[0].bookings, [{ sessionId: 'a', slotId: 'first' }])
  assert.deepEqual(booked.events[2].bookings, [])

  const noEditions = { ...original, events: [], forums: [{ ...forum, editionIds: [] }] }
  const first = applyForumCommand(noEditions, null, 'organizer', { ...create, id: 'first-edition' })
  assert.deepEqual(first.forums[0].editionIds, ['first-edition'])
  assert.equal(first.events[0].sessions.length, 0)
})

test('personal availability distinguishes full, partial, unavailable and unknown across midnight', () => {
  const event = gathering()
  let data = forumData(event)
  const midnight = instant('00:00', '15')
  const target = { start: instant('23:45'), end: instant('00:15', '15') }
  const late = { start: instant('23:30'), end: midnight }
  const early = { start: midnight, end: instant('00:30', '15') }
  data = applyForumCommand(data, event.id, 'amy', { type: 'edit-availability', ranges: [late, early], available: true })
  data = applyForumCommand(data, event.id, 'ben', { type: 'edit-availability', ranges: [late, early], available: false })
  data = applyForumCommand(data, event.id, 'clara', { type: 'edit-availability', ranges: [late], available: true })
  assert.deepEqual(availabilityForInterval(data.availability, target, ['amy', 'amy', 'ben', 'clara', 'dia']),
    { full: 1, partial: 1, unavailable: 1, unknown: 1 })
  data = applyForumCommand(data, event.id, 'clara', { type: 'edit-availability', ranges: [late], available: false })
  assert.deepEqual(availabilityForInterval(data.availability, target, ['clara']), { full: 0, partial: 0, unavailable: 0, unknown: 1 })
  assert.equal(availabilityForInterval(data.availability, late, ['clara']).unavailable, 1)
  assert.equal(overlaps({ start: target.end, end: instant('00:30', '15') }, target), false)
})

test('successive quarter edits preserve other dates and reject invalid batches atomically', () => {
  const event = gathering()
  const initial = forumData(event)
  const edit = (data: ForumData, available: boolean, ranges: Interval[]) =>
    applyForumCommand(data, event.id, 'amy', { type: 'edit-availability', available, ranges })
  const first = range('14:00', '15:00')
  const later = range('15:30', '15:45', '21')
  const both = edit(edit(initial, true, [first]), true, [later])
  assert.deepEqual(both.availability[0].ranges, [first, later])

  const split = edit(both, false, [range('14:15', '14:30')])
  assert.deepEqual(split.availability[0].ranges, [range('14:00', '14:15'), range('14:30', '15:00'), later])
  assert.deepEqual(edit(split, true, [range('14:15', '14:30')]).availability, both.availability)

  const clearedRange = range('14:00', '18:00')
  const cleared = edit(split, false, [clearedRange])
  assert.deepEqual(cleared.availability, [{ personId: 'amy', ranges: [later], answered: [clearedRange, later] }])
  const before = structuredClone(cleared)
  assert.throws(() => edit(cleared, true, [later, range('15:01', '16:00')]), /15-minute/)
  assert.throws(() => edit(cleared, true, []), /at least one/)
  assert.throws(() => applyForumCommand(cleared, event.id, null, { type: 'edit-availability', available: true, ranges: [first] }), /Sign in/)
  assert.deepEqual(cleared, before)
  assert.deepEqual(initial.availability, [])
})

test('conferences count only their own cohorts against shared availability, including while live', () => {
  const source = applyCommand(booking(), 'amy', { type: 'book', sessionId: 'a', slotId: 'first' })
  const live: ForumEvent = { ...source, phase: 'live' }
  const other: ForumEvent = {
    ...gathering(), id: 'other', availabilityRespondents: ['respondent'],
    sessions: [{
      ...session('proposal', 'owner'), speakers: ['amy'], interested: ['listener', 'owner'],
      comments: [{ id: 'comment', personId: 'commenter', createdAt: instant('14:00'), text: 'A question' }],
    }],
  }
  const period = range('15:00', '15:15')
  const command = { type: 'edit-availability' as const, available: true, ranges: [period] }
  const initial = forumData(live, other)
  const edited = applyForumCommand(initial, live.id, 'amy', command)
  const updated = applyForumCommand(edited, live.id, 'dia', command)
  assert.deepEqual(updated.events[0], { ...initial.events[0], availabilityRespondents: ['amy', 'dia'] })
  assert.deepEqual(updated.events[1], initial.events[1])
  assert.deepEqual(availabilityParticipants(other).sort(), ['amy', 'commenter', 'listener', 'organizer', 'owner', 'respondent'])
  assert.equal(availabilityForInterval(updated.availability, period, availabilityParticipants(live)).full, 1)
  assert.deepEqual(availabilityForInterval(updated.availability, period, availabilityParticipants(other)), {
    full: 1, partial: 0, unavailable: 0, unknown: 5,
  })
  assert.equal(availabilityForInterval(updated.availability, period, availabilityParticipants(updated.events[0])).full, 2)

  const movedWindow = { ...other.windows[0], ...range('09:00', '12:00') }
  const moved = applyForumCommand(updated, other.id, 'organizer', { type: 'window', window: movedWindow })
  assert.deepEqual(moved.events[1].windows, [movedWindow])
  assert.deepEqual(moved.availability, updated.availability)
})

test('viewer wall times handle a clock gap, both repeated instants, and fractional offsets', () => {
  assert.deepEqual(resolveWallTime('2026-03-08T02:15', 'America/New_York'), [])
  assert.deepEqual(resolveWallTime('2026-11-01T01:30', 'America/New_York'),
    ['2026-11-01T05:30:00.000Z', '2026-11-01T06:30:00.000Z'])
  assert.deepEqual(resolveWallTime('2026-04-05T01:45', 'Australia/Lord_Howe'),
    ['2026-04-04T14:45:00.000Z', '2026-04-04T15:15:00.000Z'])
  assert.equal(wallTime(instant('23:45'), 'Asia/Kathmandu'), '2026-11-15T05:30')
})

test('organizer date fields resolve directly to valid UTC instants', () => {
  assert.equal(parseUtcDateTime('2026-03-08T02:15'), '2026-03-08T02:15:00.000Z')
  assert.equal(parseUtcDateTime('2028-02-29T23:45'), '2028-02-29T23:45:00.000Z')
  assert.equal(parseUtcDateTime('2026-02-29T00:00'), null)
  assert.equal(parseUtcDateTime('2026-11-14T24:00'), null)
  assert.equal(parseUtcDateTime('2026-11-14T15:00-05:00'), null)
  assert.throws(() => checkInterval({ start: '2026-11-14T15:00', end: instant('16:00') }), /exact instants/)
})

test('publishing validates room compatibility, capacity, global boundaries and room contention atomically', () => {
  const planning = organize(gathering(), { type: 'begin-planning' })
  const candidate = firstRound()
  const save = (round: Round) => organize(planning, { type: 'draft', round })
  assert.equal(save(candidate).published.slots.length, 0)
  assert.throws(() => save({ ...candidate, slots: [slot('bad', 'hall')] }), /support/)
  assert.throws(() => save({ ...candidate, slots: [{ ...slot('bad'), capacity: 2 }] }), /one session/)
  const publish = (round: Round) => organize(save(round), { type: 'publish' })
  assert.throws(() => publish({ ...candidate, blocks: candidate.blocks.slice(0,1) }), /opening and one closing/)
  assert.throws(() => publish({ ...candidate, slots: [slot('clash', 'main', '14:45', '15:15')] }), /Global block/)
  assert.throws(() => publish({ ...candidate, slots: [...candidate.slots, slot('duplicate room')] }), /same room/)
  const withBreak = structuredClone(candidate)
  withBreak.blocks.push({ ...range('16:15', '16:30'), id: 'break', kind: 'break', title: 'Break' })
  assert.throws(() => publish(withBreak), /closing must come last/)
  assert.equal(publish(candidate).phase, 'booking')
})

test('booking enforces ownership, published capacity and co-presenter overlap, including atomic moves', () => {
  let event = booking()
  event.sessions[0].speakers = ['clara']
  event = applyCommand(event, 'amy', { type: 'book', sessionId: 'a', slotId: 'first' })
  assert.match(bookingProblem(event, 'clara', 'c', 'second')!, /presenter/)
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

test('Mira can claim either demo talk slot with a different audience conflict', () => {
  const [event] = seed.events
  const proposal = event.sessions.at(-1)!
  assert.equal(proposal.title, 'Who gets credit for replication?')
  assert.equal(proposal.ownerId, 'mira')
  assert.equal(event.bookings.some(booking => booking.sessionId === proposal.id), false)

  const options = event.published.slots.filter(slot => bookingProblem(event, 'mira', proposal.id, slot.id) === null)
  assert.deepEqual(options.map(({ start, roomId }) => [start, roomId]), [
    ['2027-09-16T17:00:00Z', 'assembly-room'],
    ['2027-09-17T13:30:00Z', 'methods-lab'],
  ])
  assert.deepEqual(audienceForSlot(event, seed.availability, proposal.id, options[0].id).conflicts, [])
  assert.deepEqual(audienceForSlot(event, seed.availability, proposal.id, options[1].id).conflicts, [
    { sessionId: 'citations', title: 'How fields make progress', count: 2 },
  ])
  for (const slot of options) {
    const booked = applyCommand(event, 'mira', { type: 'book', sessionId: proposal.id, slotId: slot.id, unplannedOnly: true })
    assert.deepEqual(booked.bookings, [...event.bookings, { sessionId: proposal.id, slotId: slot.id }])
    assert.deepEqual(booked.bookings.find(booking => booking.sessionId === 'public-research'), {
      sessionId: 'public-research', slotId: 'talk-first',
    })
  }
})

test('poster capacity counts claims and shared audience is unique across parallel sessions', () => {
  let event = booking()
  for (const id of ['dan', 'eve', 'fay']) event.sessions.push(session(id, id, 'poster'))
  for (const id of ['dan', 'eve']) event = applyCommand(event, id, { type: 'book', sessionId: id, slotId: 'posters' })
  assert.match(bookingProblem(event, 'fay', 'fay', 'posters')!, /full/)
  for (const [id, people] of [['a', ['kim','lee']], ['dan', ['kim']], ['eve', ['kim','lee']]] as const) {
    event.sessions.find(item => item.id === id)!.interested = [...people]
  }
  const result = audienceForSlot(event, [], 'a', 'first')
  assert.equal(result.unknown, 2)
  assert.equal(result.clashing, 2)
  assert.deepEqual(result.conflicts, [{ sessionId: 'dan', title: 'dan', count: 1 }, { sessionId: 'eve', title: 'eve', count: 2 }])

  event = applyCommand(event, 'amy', { type: 'book', sessionId: 'a', slotId: 'first' })
  const posterAudience = audienceForSlot(event, [], 'dan', 'posters')
  assert.equal(posterAudience.clashing, 1)
  assert.deepEqual(posterAudience.conflicts, [{ sessionId: 'a', title: 'a', count: 1 }])
})

test('additional capacity publishes together, preserves bookings, and moves closing to the final day', () => {
  const initial = booking()
  let event = organize(initial, { type: 'begin-extension' })
  event = applyCommand(event, 'amy', { type: 'book', sessionId: 'a', slotId: 'first' })
  event = organize(event, { type: 'window', window: { id: 'extra', label: 'Sunday', ...range('12:00', '15:00', '15') } })
  const extra = { ...slot('extra'), ...range('12:00', '13:00', '15') }
  event = organize(event, { type: 'draft', round: { slots: [extra], blocks: [] } })
  assert.match(bookingProblem(event, 'ben', 'b', extra.id)!, /published/)
  assert.deepEqual(event.published.blocks, initial.published.blocks)
  const next = organize(event, { type: 'publish' })
  assert.deepEqual(next.bookings, event.bookings)
  assert.deepEqual(next.draft, { slots: [], blocks: [] })
  assert.equal(next.published.blocks.find(b => b.id === 'close')!.end, instant('13:15', '15'))
  assert.equal(bookingProblem(next, 'ben', 'b', extra.id), null)
})

test('an empty capacity round can end without changing bookings or discarding proposed windows', () => {
  let event = organize(booking(), { type: 'begin-extension' })
  event = applyCommand(event, 'amy', { type: 'book', sessionId: 'a', slotId: 'first' })
  event = organize(event, { type: 'window', window: { id: 'next', label: 'Next window', ...range('12:00', '15:00', '15') } })
  const end = { type: 'end-empty-extension' } as const
  assert.throws(() => applyCommand(event, 'amy', end), /organizer/)
  const withDraft = organize(event, { type: 'draft', round: { slots: [{ ...slot('extra'), ...range('12:00', '13:00', '15') }], blocks: [] } })
  assert.throws(() => organize(withDraft, end), /Remove the draft programme items/)
  assert.deepEqual(organize(event, end), { ...event, phase: 'booking' })
})

test('freeze requires the common meeting URL and mapped rooms, then locks programme changes', () => {
  let event = booking()
  assert.throws(() => organize(event, { type: 'freeze' }), /URL/)
  assert.throws(() => organize(event, { type: 'meeting', url: 'javascript:alert(1)' }), /HTTP/)
  event = organize(event, { type: 'meeting', url: 'https://example.org/forum' })
  assert.throws(() => organize(event, { type: 'freeze' }), /Main/)
  for (const room of event.rooms) event = organize(event, { type: 'map-room', roomId: room.id, destination: room.name })
  event = organize(event, { type: 'freeze' })
  assert.equal(event.phase, 'live')
  assert.throws(() => organize(event, { type: 'begin-extension' }), /phase/)
  assert.throws(() => applyForumCommand(forumData(event), null, 'amy', { type: 'forum-interest', forumId: 'forum-forum', sessionId: 'a' }), /closed/)
  assert.match(bookingProblem(event, 'amy', 'a', 'first')!, /closed/)
})

test('freeze requires the configured main room for plenaries even without its own slots', () => {
  const booked = booking()
  const posterOnly = { ...booked, published: { ...booked.published, slots: booked.published.slots.filter(s => s.format === 'poster') } }
  let event = organize(posterOnly, { type: 'meeting', url: 'https://example.org/forum' })
  event = organize(event, { type: 'map-room', roomId: 'hall', destination: 'Poster gallery' })
  assert.throws(() => organize(event, { type: 'freeze' }), /Main/)
  const withMain = organize(event, { type: 'map-room', roomId: 'main', destination: 'Main stage' })
  assert.equal(organize(withMain, { type: 'freeze' }).phase, 'live')

  const posterHall = event.rooms.find(room => room.id === 'hall')!
  const planning = organize({ ...gathering(), rooms: [posterHall] }, { type: 'begin-planning' })
  const draft = organize(planning, { type: 'draft', round: posterOnly.published })
  const published = organize(draft, { type: 'publish' })
  const venueReady = organize(published, { type: 'meeting', url: event.meetingUrl })
  assert.equal(organize(venueReady, { type: 'freeze' }).phase, 'live')
})

test('freeze rejects overlapping bookings mapped to the same breakout destination across logical rooms', () => {
  let event = organize(booking(), { type: 'meeting', url: 'https://example.org/forum' })
  for (const room of event.rooms) {
    const destination = room.id === 'east' ? 'north wing' : 'North Wing'
    event = organize(event, { type: 'map-room', roomId: room.id, destination })
  }
  event = applyCommand(event, 'amy', { type: 'book', sessionId: 'a', slotId: 'first' })
  event = applyCommand(event, 'ben', { type: 'book', sessionId: 'b', slotId: 'second' })
  assert.throws(() => organize(event, { type: 'freeze' }), /North Wing/)
  event = organize(event, { type: 'map-room', roomId: 'east', destination: 'East Wing' })
  assert.equal(organize(event, { type: 'freeze' }).phase, 'live')
})
