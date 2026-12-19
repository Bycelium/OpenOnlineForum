import assert from 'node:assert/strict'
import test from 'node:test'
import { applyAvailabilityCommand, availabilityForInterval, slotAvailability } from './calendar.ts'
import type { AvailabilityStatus } from './model.ts'
import type { ForumData } from '../open_forum/data.ts'
import { forumAvailabilityParticipants } from '../open_forum/project_sessions.ts'
import { overlaps } from '../time.ts'
import type { Interval } from '../time.ts'
import { applyForumCommand, forumData, gathering, instant, range, session } from '../../tests/fixtures/forum.ts'

test('personal availability distinguishes full, partial, maybe, unavailable and unknown across midnight', () => {
  const event = gathering()
  let data = forumData(event)
  const midnight = instant('00:00', '15')
  const target = { start: instant('23:45'), end: instant('00:15', '15') }
  const late = { start: instant('23:30'), end: midnight }
  const early = { start: midnight, end: instant('00:30', '15') }
  data = applyForumCommand(data, event.id, 'amy', { type: 'edit-availability', ranges: [late, early], status: 'available' })
  data = applyForumCommand(data, event.id, 'ben', { type: 'edit-availability', ranges: [late, early], status: 'unavailable' })
  data = applyForumCommand(data, event.id, 'clara', { type: 'edit-availability', ranges: [late], status: 'available' })
  data = applyForumCommand(data, null, 'dia', { type: 'edit-availability', ranges: [late, early], status: 'maybe' })
  assert.deepEqual(availabilityForInterval(data.availability, target, ['amy', 'amy', 'ben', 'clara', 'dia', 'organizer']),
    { full: 1, partial: 1, maybe: 1, unavailable: 1, unknown: 1 })
  data = applyForumCommand(data, event.id, 'clara', { type: 'edit-availability', ranges: [late], status: 'unavailable' })
  assert.deepEqual(availabilityForInterval(data.availability, target, ['clara']), { full: 0, partial: 0, maybe: 0, unavailable: 0, unknown: 1 })
  assert.equal(availabilityForInterval(data.availability, late, ['clara']).unavailable, 1)
  assert.equal(overlaps({ start: target.end, end: instant('00:30', '15') }, target), false)
})

test('successive quarter edits preserve other dates and reject invalid batches atomically', () => {
  const event = gathering()
  const initial = forumData(event)
  const edit = (data: ForumData, status: AvailabilityStatus, ranges: Interval[]) =>
    applyForumCommand(data, event.id, 'amy', { type: 'edit-availability', status, ranges })
  const first = range('14:00', '15:00')
  const later = range('15:30', '15:45', '21')
  const both = edit(edit(initial, 'available', [first]), 'available', [later])
  assert.deepEqual(both.availability[0].ranges, [first, later])

  const split = edit(both, 'unavailable', [range('14:15', '14:30')])
  assert.deepEqual(split.availability[0].ranges, [range('14:00', '14:15'), range('14:30', '15:00'), later])
  assert.deepEqual(edit(split, 'available', [range('14:15', '14:30')]).availability, both.availability)

  const clearedRange = range('14:00', '18:00')
  const cleared = edit(split, 'unavailable', [clearedRange])
  assert.deepEqual(cleared.availability, [{ personId: 'amy', ranges: [later], answered: [clearedRange, later] }])
  const before = structuredClone(cleared)
  assert.throws(() => edit(cleared, 'available', [later, range('15:01', '16:00')]), /15-minute/)
  assert.throws(() => edit(cleared, 'available', []), /at least one/)
  assert.throws(() => applyForumCommand(cleared, event.id, null, { type: 'edit-availability', status: 'available', ranges: [first] }), /Sign in/)
  assert.deepEqual(cleared, before)
  assert.deepEqual(initial.availability, [])
})

test('bulk answers replace each other and retain green hours across the whole week', () => {
  const first = range('00:00', '23:45')
  const second = range('00:00', '23:45', '15')
  const green = range('14:00', '17:00')
  const morning = range('08:00', '09:00')
  const initial = forumData({ ...gathering(), phase: 'live' })
  const edit = (data: ForumData, status: AvailabilityStatus, ranges: Interval[], preserveAvailable?: true) =>
    applyAvailabilityCommand(data, 'amy', { type: 'edit-availability', status, ranges, preserveAvailable })
  const maybe = edit(initial, 'maybe', [first, second], true).data
  const precise = edit(maybe, 'available', [green]).data
  assert.deepEqual(precise.availability[0].tentative, [range('00:00', '14:00'), range('17:00', '23:45'), second])

  const unavailable = edit(precise, 'unavailable', [first, second], true).data
  assert.deepEqual(unavailable.availability[0], { personId: 'amy', ranges: [green], answered: [first, second] })
  assert.equal(availabilityForInterval(unavailable.availability, morning, ['amy']).unavailable, 1)
  const tentative = edit(unavailable, 'maybe', [first, second], true).data
  assert.deepEqual(tentative.availability, precise.availability)
  assert.equal(availabilityForInterval(tentative.availability, morning, ['amy']).maybe, 1)
  assert.strictEqual(tentative.events, initial.events)
})

test('clearing and undo restore only affected time and preserve changes saved in another tab', () => {
  const initial = forumData()
  const morning = range('09:00', '10:00')
  const green = range('14:00', '17:00')
  const wholeDay = range('00:00', '23:45')
  const simultaneousInside = range('14:30', '15:00')
  const simultaneousOutside = range('15:00', '16:00', '15')
  const edit = (data: ForumData, status: AvailabilityStatus, ranges: Interval[]) =>
    applyAvailabilityCommand(data, 'amy', { type: 'edit-availability', status, ranges })
  const maybe = edit(initial, 'maybe', [morning]).data
  const precise = edit(maybe, 'available', [green]).data
  const erase = edit(precise, 'unknown', [range('15:00', '15:15')])
  assert.deepEqual(erase.data.availability[0].ranges, [range('14:00', '15:00'), range('15:15', '17:00')])
  assert.equal(availabilityForInterval(erase.data.availability, range('15:00', '15:15'), ['amy']).unknown, 1)
  const cleared = edit(precise, 'unknown', [wholeDay])
  assert.deepEqual(cleared.data.availability, [])

  const current = edit(cleared.data, 'unavailable', [simultaneousInside, simultaneousOutside]).data
  const restored = applyAvailabilityCommand(current, 'amy', { type: 'restore-availability', changes: cleared.undo }).data
  assert.deepEqual(restored.availability[0].ranges, [range('14:00', '14:30'), range('15:00', '17:00')])
  assert.deepEqual(restored.availability[0].tentative, [morning])
  assert.equal(availabilityForInterval(restored.availability, simultaneousInside, ['amy']).unavailable, 1)
  assert.equal(availabilityForInterval(restored.availability, simultaneousOutside, ['amy']).unavailable, 1)
  assert.throws(() => applyAvailabilityCommand(current, null, { type: 'restore-availability', changes: cleared.undo }), /Sign in/)
})

test('the least certain response across a slot distinguishes unavailable, maybe, unknown and confirmed time', () => {
  const availability = [{
    personId: 'amy', answered: [range('14:00', '15:00'), range('15:30', '16:00')],
    ranges: [range('14:00', '14:15'), range('15:45', '16:00')], tentative: [range('14:15', '14:30')],
  }]
  assert.equal(slotAvailability(availability, 'amy', range('14:00', '14:15')), 'available')
  assert.equal(slotAvailability(availability, 'amy', range('13:45', '14:15')), 'unknown')
  assert.equal(slotAvailability(availability, 'amy', range('13:45', '14:30')), 'maybe')
  assert.equal(slotAvailability(availability, 'amy', range('14:15', '14:30')), 'maybe')
  assert.equal(slotAvailability(availability, 'amy', range('14:00', '14:45')), 'unavailable')
  assert.equal(slotAvailability(availability, 'amy', range('14:30', '15:00')), 'unavailable')
  assert.equal(slotAvailability(availability, 'amy', range('15:00', '15:30')), 'unknown')
  assert.equal(slotAvailability(availability, 'amy', range('15:15', '16:00')), 'unavailable')
  assert.equal(slotAvailability(availability, 'ben', range('14:00', '16:00')), 'unknown')
})

test('forums count their current bookmark cohorts against shared personal availability', () => {
  const initial = forumData(
    { ...gathering(), phase: 'live', sessions: [{ ...session('one', 'amy'), interested: ['amy', 'ben', 'amy'] }, session('two', 'amy')] },
    { ...gathering(), id: 'other', sessions: [{ ...session('three', 'dia'), interested: ['clara'] }] },
  )
  const period = range('15:00', '15:15')
  const command = { type: 'edit-availability', status: 'available', ranges: [period] } as const
  const edited = applyForumCommand(initial, 'forum', 'amy', command)
  const updated = applyForumCommand(edited, null, 'dia', command)
  assert.strictEqual(updated.events, initial.events)
  assert.strictEqual(updated.forums, initial.forums)
  assert.deepEqual(forumAvailabilityParticipants(initial.forums[0], [initial.events[0]], Date.parse(period.start)), ['amy', 'ben'])
  const participants = forumAvailabilityParticipants(initial.forums[1], [initial.events[1]], Date.parse(period.start))
  assert.deepEqual(participants, ['clara', 'dia'])
  assert.deepEqual(availabilityForInterval(updated.availability, period, participants), {
    full: 1, partial: 0, maybe: 0, unavailable: 0, unknown: 1,
  })
})
