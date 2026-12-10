import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { PollWindow } from '../src/core/model.ts'
import { wallTime } from '../src/core/time.ts'
import { seed } from '../src/data/seed.ts'
import { availabilityWeek, availabilityWeekStarts, conferenceAvailabilityQuarters, intervalLabel, personalAvailabilityWeek, proposalStartDate, weekStartForDate } from '../src/ui/availabilityTime.ts'

const window = (id: string, start: string, end: string): PollWindow => ({ id, label: id, start, end })

test('availability weeks track proposed boundaries across local midnight within the comparison dates', () => {
  const zone = 'Asia/Kathmandu'
  const start = '2027-09-26T18:00:00.000Z'
  const midnight = '2027-09-26T18:15:00.000Z'
  const end = '2027-09-26T18:30:00.000Z'
  const event = { ...seed.events[0], windows: [window('one', start, midnight)] }

  assert.deepEqual(availabilityWeekStarts(event.windows, zone), ['2027-09-13', '2027-09-20', '2027-09-27', '2027-10-04'])
  const beforeMidnight = availabilityWeek(event, '2027-09-20', zone, [])
  assert.equal(beforeMidnight.days.length, 7)
  assert.deepEqual(beforeMidnight.days.filter(day => day.slots.some(slot => slot.windowIds.length)).map(day => day.date), ['2027-09-26'])
  assert.equal(beforeMidnight.days[6].slots.find(slot => slot.windowIds.length)?.row, 95)

  event.windows = [window('one', start, end)]
  const afterMidnight = availabilityWeek(event, '2027-09-27', zone, [])
  assert.equal(afterMidnight.days[0].date, '2027-09-27')
  assert.equal(afterMidnight.days[0].slots[0].start, midnight)
  assert.equal(afterMidnight.days[0].slots[0].row, 0)
  assert.deepEqual(afterMidnight.days[0].slots[0].windowIds, ['one'])
})

test('repeated hours occupy separate rows while other weekdays share the clock axis', () => {
  const zone = 'America/New_York'
  const start = '2027-11-07T05:00:00.000Z'
  const end = '2027-11-07T07:15:00.000Z'
  const event = { ...seed.events[0], windows: [
    window('wednesday', '2027-11-03T06:00:00Z', '2027-11-03T06:15:00Z'),
    window('sunday', start, end),
  ] }
  const week = availabilityWeek(event, '2027-11-01', zone, [])
  const sunday = week.days[6].slots.filter(slot => slot.windowIds.length)

  assert.equal(sunday.length, 9)
  assert.deepEqual(sunday.slice(0, 4).map(slot => wallTime(slot.start, zone)),
    sunday.slice(4, 8).map(slot => wallTime(slot.start, zone)))
  assert.deepEqual(sunday.map(slot => slot.row), [4, 5, 6, 7, 8, 9, 10, 11, 12])
  assert.equal(week.days[2].slots.find(slot => slot.windowIds.length)?.row, sunday[8].row)
  assert.deepEqual(week.axis.slice(1, 4), [
    { row: 4, label: '01:00', repeated: false },
    { row: 8, label: '01:00', repeated: true },
    { row: 12, label: '02:00', repeated: false },
  ])
})

test('conference quarters count current attendees once and exclude calendars outside the cohort', () => {
  const start = '2027-09-16T13:00:00.000Z'
  const overlap = '2027-09-16T13:15:00.000Z'
  const end = '2027-09-16T13:30:00.000Z'
  const event = {
    ...seed.events[0], sessions: [], organizerIds: ['mira', 'organizer'],
    windows: [window('one', start, end), window('two', overlap, end)], availabilityRespondents: ['mira', 'visitor'],
  }
  const availability = [
    { personId: 'mira', ranges: [{ start, end }], answered: [{ start, end }] },
    { personId: 'visitor', ranges: [], answered: [{ start: overlap, end }] },
    { personId: 'other-forum', ranges: [{ start, end }], answered: [{ start, end }] },
  ]

  const week = availabilityWeek(event, '2027-09-13', 'UTC', availability)
  const quarters = week.days[3].slots.filter(slot => slot.windowIds.length)
  assert.equal(quarters.length, 2)
  assert.deepEqual(quarters[1].windowIds, ['one', 'two'])
  assert.deepEqual(quarters[0].counts, { full: 1, partial: 0, unavailable: 0, unknown: 2 })
  assert.deepEqual(quarters[1].counts, { full: 1, partial: 0, unavailable: 1, unknown: 1 })
})

test('nearby counts start and end at UTC date boundaries and remain scoped to the selected proposal and edition', () => {
  const first = { ...window('broad', '2027-01-11T00:00:00Z', '2027-01-18T00:00:00Z'), dateOnly: true } as const
  const second = window('exact', '2027-01-25T13:00:00Z', '2027-01-25T16:00:00Z')
  const event = { ...seed.events[0], sessions: [], organizerIds: ['organizer'], availabilityRespondents: ['guest'], windows: [first, second] }
  const range = { start: '2027-01-01T00:00:00Z', end: '2027-02-02T00:00:00Z' }
  const calendars = [
    { personId: 'guest', ranges: [range], answered: [range] },
    { personId: 'another-edition', ranges: [range], answered: [range] },
  ]
  const zone = 'America/New_York'
  assert.equal(proposalStartDate(first, zone), '2027-01-11')
  assert.equal(proposalStartDate(window('legacy', first.start, first.end), zone), '2027-01-10')

  const calendar = personalAvailabilityWeek('2027-01-18', 'UTC')
  const all = conferenceAvailabilityQuarters(event, calendar, calendars)
  assert.equal(all.size, 7 * 96)
  const openQuarter = all.get('2027-01-18T00:00:00.000Z')
  assert.deepEqual(openQuarter?.counts, { full: 1, partial: 0, unavailable: 0, unknown: 1 })
  assert.deepEqual(openQuarter?.windowIds, [])
  const next = personalAvailabilityWeek('2027-01-25', 'UTC')
  assert.equal(conferenceAvailabilityQuarters(event, next, calendars, first.id).size, 0)
  const secondComparison = conferenceAvailabilityQuarters(event, next, calendars, second.id)
  assert.equal(secondComparison.size, 7 * 96)
  assert.deepEqual(secondComparison.get('2027-01-25T12:45:00.000Z')?.windowIds, [])
  assert.deepEqual(secondComparison.get('2027-01-25T13:00:00.000Z')?.windowIds, ['exact'])
  assert.deepEqual(secondComparison.get('2027-01-25T16:00:00.000Z')?.windowIds, [])
  const finalWeek = personalAvailabilityWeek('2027-02-01', 'UTC')
  const tail = conferenceAvailabilityQuarters(event, finalWeek, calendars, second.id)
  assert.equal(tail.size, 96)
  assert.equal([...tail.keys()].at(-1), '2027-02-01T23:45:00.000Z')
  const beyond = personalAvailabilityWeek('2027-02-08', 'UTC')
  assert.equal(conferenceAvailabilityQuarters(event, beyond, calendars).size, 0)
})

test('full proposal labels distinguish matching wall times in the repeated hour', () => {
  const zone = 'America/New_York'
  const first = window('first', '2027-11-07T05:00:00Z', '2027-11-07T05:15:00Z')
  const second = window('second', '2027-11-07T06:00:00Z', '2027-11-07T06:15:00Z')
  assert.equal(intervalLabel(first, zone, 'full'), 'Sunday, 7 November 2027, 01:00 GMT-4 – 01:15 GMT-4')
  assert.equal(intervalLabel(second, zone, 'full'), 'Sunday, 7 November 2027, 01:00 GMT-5 – 01:15 GMT-5')
})

test('personal calendars cover every quarter of any selected UTC week', () => {
  const monday = weekStartForDate('2032-02-29')
  assert.equal(monday, '2032-02-23')
  assert.equal(weekStartForDate(monday, -1), '2032-02-16')
  assert.equal(weekStartForDate(monday, 1), '2032-03-01')

  const week = personalAvailabilityWeek(monday, 'UTC')
  assert.equal(week.days.length, 7)
  assert.equal(week.rowCount, 96)
  assert.equal(week.axis[0].label, '00:00')
  assert.equal(week.axis.at(-1)?.label, '23:00')
  for (const day of week.days) {
    assert.equal(day.slots.length, 96)
    assert.deepEqual(day.slots.map(slot => slot.row), Array.from({ length: 96 }, (_, row) => row))
  }
  assert.equal(week.days[0].slots[0].start, '2032-02-23T00:00:00.000Z')
  assert.equal(week.days[6].slots.at(-1)?.end, '2032-03-01T00:00:00.000Z')
})

test('personal calendars include the repeated DST hour and omit skipped local quarters', () => {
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
})

test('fixed offsets that shift quarter boundaries retain the actual display minutes', () => {
  const week = personalAvailabilityWeek('2027-01-11', '+00:07')
  assert.equal(week.axis[0].label, '00:07')
  assert.equal(week.axis[8].label, '08:07')
  assert.equal(week.days[0].slots[0].start, '2027-01-11T00:00:00.000Z')
})
