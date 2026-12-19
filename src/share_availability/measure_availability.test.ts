import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Availability } from './model.ts'
import type { Interval } from '../time.ts'
import { wallTime } from '../time.ts'
import {
  adjacentMonth, availabilityMonth, bestWeekAvailability, hasAvailabilityAnswerSoon, indexAvailability, intervalLabel,
  personalAvailabilityWeek, summarizeAvailability,
} from './measure_availability.ts'

const range = (start: string, end: string): Interval => ({ start, end })
const available = (personId: string, ...ranges: Interval[]): Availability => ({ personId, ranges, answered: ranges })

test('the initial calendar contains the next four weeks, crossing month boundaries from any weekday', () => {
  const days = availabilityMonth('2032-02-27', null, 'Asia/Kathmandu')
  assert.equal(days.length, 28)
  assert.equal(days[0].date, '2032-02-27')
  assert.equal(days.at(-1)?.date, '2032-03-25')
  assert.equal(days[0].slots[0].start, '2032-02-26T18:15:00.000Z')
  assert.equal(adjacentMonth('2032-02-27', 1), '2032-03-01')
  assert.equal(adjacentMonth('2032-01-27', -1), '2031-12-01')

  const february = availabilityMonth('2032-02-27', '2032-02-01', 'UTC')
  assert.equal(february[0].date, '2032-02-01')
  assert.equal(february[28].date, '2032-02-29')
  assert.equal(february.length, 35)
  assert.equal(february.at(-1)?.date, '2032-03-06')
})

test('day count requires the same people across a full continuous hour', () => {
  const [day, zero, unknown] = availabilityMonth('2027-09-16', null, 'UTC')
  const start = '2027-09-16T13:00:00.000Z'
  const middle = '2027-09-16T13:30:00.000Z'
  const end = '2027-09-16T14:00:00.000Z'
  const full = range(start, end)
  const maybe = range('2027-09-17T06:00:00.000Z', '2027-09-17T08:00:00.000Z')
  const calendars = [
    available('mira', range(start, middle), range(middle, end)),
    available('alice', range(start, middle)),
    available('ben', range(middle, end)),
    { personId: 'clara', ranges: [], answered: [full, maybe], tentative: [full, maybe] },
    { personId: 'dan', ranges: [], answered: [full] },
    available('other-forum', full),
  ]
  const index = indexAvailability(calendars, ['mira', 'mira', 'alice', 'ben', 'clara', 'dan', 'unknown'])
  const [first, second, third] = summarizeAvailability([day, zero, unknown], index)

  assert.equal(first.full, 1)
  assert.equal(first.best?.start, start)
  assert.equal(first.best?.end, end)
  assert.deepEqual(first.best?.counts, { full: 1, partial: 2, maybe: 1, unavailable: 1, unknown: 1 })
  assert.equal(second.answered, true)
  assert.equal(second.full, 0)
  assert.equal(second.best?.counts.maybe, 1)
  assert.equal(third.answered, false)
  assert.equal(third.best, undefined)
})

test('a week can have a best continuous hour across local midnight', () => {
  const days = availabilityMonth('2027-09-22', null, 'UTC').slice(0, 7)
  const midnight = range('2027-09-22T23:30:00.000Z', '2027-09-23T00:30:00.000Z')
  const index = indexAvailability([available('person', midnight)], ['person'])
  assert.equal(summarizeAvailability(days, index)[0].full, 0)
  assert.equal(summarizeAvailability(days, index)[1].full, 0)
  assert.deepEqual(bestWeekAvailability(days, index), {
    ...midnight, counts: { full: 1, partial: 0, maybe: 0, unavailable: 0, unknown: 0 },
  })
})

test('full interval labels distinguish matching wall times in the repeated hour', () => {
  const zone = 'America/New_York'
  const first = range('2027-11-07T05:00:00Z', '2027-11-07T05:15:00Z')
  const second = range('2027-11-07T06:00:00Z', '2027-11-07T06:15:00Z')
  assert.equal(intervalLabel(first, zone, 'full'), 'Sunday, 7 November 2027, 01:00 GMT-4 – 01:15 GMT-4')
  assert.equal(intervalLabel(second, zone, 'full'), 'Sunday, 7 November 2027, 01:00 GMT-5 – 01:15 GMT-5')
})

test('the editor includes repeated DST quarters and omits skipped local ones', () => {
  const zone = 'America/New_York'
  const spring = personalAvailabilityWeek('2027-03-08', zone)
  assert.equal(spring.rowCount, 96)
  assert.equal(spring.days[6].slots.length, 92)
  assert.deepEqual(spring.days[6].slots.slice(7, 9).map(slot => slot.row), [7, 12])

  const fall = personalAvailabilityWeek('2027-11-01', zone)
  assert.equal(fall.rowCount, 100)
  assert.equal(fall.days[6].slots.length, 100)
  assert.equal(fall.days[5].slots.length, 96)
  const repeated = fall.days[6].slots.filter(slot => wallTime(slot.start, zone).endsWith('T01:30'))
  assert.deepEqual(repeated.map(slot => slot.row), [6, 10])
  assert.deepEqual(repeated.map(slot => slot.start), ['2027-11-07T05:30:00.000Z', '2027-11-07T06:30:00.000Z'])
  const first = range('2027-11-07T05:45:00.000Z', '2027-11-07T06:45:00.000Z')
  const index = indexAvailability([available('a', first)], ['a'])
  assert.equal(summarizeAvailability(fall.days, index).at(-1)?.best?.start, first.start)
})

test('fixed offsets that shift quarter boundaries retain the actual display minutes', () => {
  const week = personalAvailabilityWeek('2027-01-11', '+00:07')
  assert.equal(week.axis[0].label, '00:07')
  assert.equal(week.axis[8].label, '08:07')
  assert.equal(week.days[0].slots[0].start, '2027-01-11T00:00:00.000Z')
})

test('a forthcoming explicit No or Maybe suppresses the bookmark prompt, and past marks do not', () => {
  const zone = 'America/New_York'
  const now = new Date('2027-10-29T12:00:00.000Z')
  const past = range('2027-10-29T10:00:00.000Z', '2027-10-29T11:00:00.000Z')
  const maybe = range('2027-10-29T11:45:00.000Z', '2027-10-29T12:15:00.000Z')
  const within = range('2027-11-26T04:30:00.000Z', '2027-11-26T04:45:00.000Z')
  const after = range('2027-11-26T05:00:00.000Z', '2027-11-26T05:15:00.000Z')
  assert.equal(hasAvailabilityAnswerSoon([available('a', past)], 'a', zone, now), false)
  assert.equal(hasAvailabilityAnswerSoon([{ personId: 'a', ranges: [], tentative: [maybe], answered: [maybe] }], 'a', zone, now), true)
  assert.equal(hasAvailabilityAnswerSoon([{ personId: 'a', ranges: [], answered: [within] }], 'a', zone, now), true)
  assert.equal(hasAvailabilityAnswerSoon([available('a', after)], 'a', zone, now), false)
})
