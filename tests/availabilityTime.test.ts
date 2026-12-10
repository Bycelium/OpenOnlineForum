import assert from 'node:assert/strict'
import { test } from 'node:test'
import { wallTime } from '../src/core/time.ts'
import { intervalsByLocalDay } from '../src/ui/availabilityTime.ts'

test('availability dates contain only occupied quarters across local midnight', () => {
  const zone = 'Asia/Kathmandu'
  const start = '2027-09-30T18:00:00.000Z'
  const midnight = '2027-09-30T18:15:00.000Z'
  const end = '2027-09-30T18:30:00.000Z'

  const endingAtMidnight = intervalsByLocalDay({ start, end: midnight }, zone)
  assert.deepEqual([...endingAtMidnight], [['2027-09-30', [{ start, end: midnight }]]])

  const crossingMidnight = intervalsByLocalDay({ start, end }, zone)
  assert.deepEqual([...crossingMidnight], [
    ['2027-09-30', [{ start, end: midnight }]],
    ['2027-10-01', [{ start: midnight, end }]],
  ])
})

test('availability dates retain distinct quarters during a repeated hour', () => {
  const zone = 'America/New_York'
  const start = '2027-11-07T05:00:00.000Z'
  const end = '2027-11-07T07:00:00.000Z'
  const dates = intervalsByLocalDay({ start, end }, zone)
  const slots = dates.get('2027-11-07') ?? []

  assert.equal(dates.size, 1)
  assert.equal(slots.length, 8)
  assert.equal(new Set(slots.map(slot => slot.start)).size, 8)
  assert.deepEqual(slots.slice(0, 4).map(slot => wallTime(slot.start, zone)),
    slots.slice(4).map(slot => wallTime(slot.start, zone)))
  assert.equal(slots.at(-1)?.end, end)
})
