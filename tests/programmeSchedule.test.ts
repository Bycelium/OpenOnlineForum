import assert from 'node:assert/strict'
import { test } from 'node:test'
import { seed } from '../src/data/seed.ts'
import { programmeDays, scheduledItems } from '../src/ui/programmeSchedule.ts'
import type { ScheduleItem } from '../src/ui/programmeSchedule.ts'

const slot = (id: string, roomId: string, start: string, end: string): ScheduleItem => ({
  id, start, end, roomId, type: 'slot', format: 'talk', capacity: 1, sessions: [], open: 1,
})
const time = (clock: string) => `2027-09-16T${clock}:00Z`

test('a slot groups all booked posters with its remaining capacity', () => {
  const event = structuredClone(seed.events[0])
  const poster = event.sessions.find(session => session.id === 'metadata')!
  event.sessions.push({ ...poster, id: 'second-poster', ownerId: 'noor' })
  event.bookings.push({ sessionId: 'second-poster', slotId: 'poster-first' })

  const posters = scheduledItems(event).filter(item => item.id === 'poster-first')
  assert.equal(posters.length, 1)
  const hall = posters[0]
  assert.equal(hall.type, 'slot')
  assert.deepEqual(hall.sessions.map(session => session.id), ['metadata', 'second-poster'])
  assert.equal(hall.open, 2)
  const liveHall = scheduledItems({ ...event, phase: 'live' }).find(item => item.id === hall.id)
  assert.equal(liveHall?.type, 'slot')
  assert.equal(liveHall.open, 0)
})

test('staggered room slots share boundaries, including the endpoint where a common break starts', () => {
  const talk = slot('talk', 'main', time('13:30'), time('14:00'))
  const panel = slot('panel', 'field', time('13:45'), time('14:30'))
  const workshop = slot('workshop', 'main', time('14:00'), time('14:30'))
  const pause: ScheduleItem = { id: 'break', kind: 'break', type: 'block', title: 'Break', start: time('14:30'), end: time('14:45') }

  const [day] = programmeDays([pause, panel, workshop, talk], ['main', 'field', 'empty'], 'UTC')
  assert.deepEqual(day.rooms, ['main', 'field'])
  assert.deepEqual(day.boundaries, ['13:30', '13:45', '14:00', '14:30', '14:45'].map(clock => Date.parse(time(clock))))
  assert.deepEqual(day.entries.map(({ item, from, to }) => [item.id, from, to]), [
    ['talk', 0, 2], ['panel', 1, 3], ['workshop', 2, 3], ['break', 3, 4],
  ])
})

test('local midnight clips a continuing session beside later slots without adding a day at an exact end', () => {
  const talk = slot('talk', 'main', time('14:30'), time('15:45'))
  const panel = slot('panel', 'field', time('15:30'), time('16:00'))
  const earlier = slot('earlier', 'field', time('14:30'), time('15:00'))
  const days = programmeDays([panel, earlier, talk], ['main', 'field'], 'Asia/Tokyo')

  assert.deepEqual(days.map(day => day.date), ['2027-09-16', '2027-09-17'])
  assert.deepEqual(days[0].entries.map(({ item, end, continued }) => [item.id, end, continued]), [
    ['talk', Date.parse(time('15:00')), false], ['earlier', Date.parse(time('15:00')), false],
  ])
  assert.deepEqual(days[1].entries.map(({ item, from, to, continued }) => [item.id, from, to, continued]), [
    ['talk', 0, 2, true], ['panel', 1, 3, false],
  ])
})

test('a rollback across midnight keeps repeated-date segments in instant order within each day', () => {
  const time = (clock: string) => Date.parse(`2008-11-02T${clock}Z`)
  const talk = slot('talk', 'main', '2008-11-02T02:15:00Z', '2008-11-02T04:00:00Z')
  const days = programmeDays([talk], ['main'], 'America/St_Johns')

  assert.deepEqual(days.map(day => day.date), ['2008-11-01', '2008-11-02'])
  assert.deepEqual(days.map(day => day.entries.map(({ start, end, continued }) => [start, end, continued])), [
    [[time('02:15'), time('02:30'), false], [time('02:31'), time('03:30'), true]],
    [[time('02:30'), time('02:31'), true], [time('03:30'), time('04:00'), true]],
  ])
})
