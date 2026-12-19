import assert from 'node:assert/strict'
import { test } from 'node:test'
import { seed } from '../../demo/seed_demo.ts'
import { agendaSchedule, programmeDays, scheduledItems as readSchedule } from './lay_out_programme.ts'
import type { ScheduleItem } from './lay_out_programme.ts'

const slot = (id: string, roomId: string, start: string, end: string): ScheduleItem => ({
  id, start, end, roomId, type: 'slot', format: 'talk', capacity: 1, sessions: [], open: 1,
})
const time = (clock: string) => `2027-09-16T${clock}:00Z`
const fixtureNow = Date.parse(time('12:00'))
const scheduledItems: typeof readSchedule = (event, now = fixtureNow) => readSchedule(event, now)

test('a slot groups all booked posters with its remaining capacity', () => {
  const event = seed.events.find(edition => edition.id === 'assembly')!
  const posters = scheduledItems(event).filter(item => item.id === 'poster-first')
  assert.equal(posters.length, 1)
  const hall = posters[0]
  assert.equal(hall.type, 'slot')
  assert.deepEqual(hall.sessions.map(session => session.id), ['metadata', 'software-maintenance'])
  assert.equal(hall.open, 2)
  const liveHall = scheduledItems({ ...event, phase: 'live' }).find(item => item.id === hall.id)
  assert.equal(liveHall?.type, 'slot')
  assert.equal(liveHall.open, 0)
})

test('the programme retains ended bookings and closes their open places at the end instant', () => {
  const event = seed.events.find(edition => edition.id === 'assembly')!
  const slot = event.published.slots.find(item => item.id === 'poster-first')!
  const ended = Date.parse(slot.end)
  const missed = {
    ...event, bookings: event.bookings.map(booking =>
      booking.sessionId === 'metadata' ? { ...booking, missed: true as const } : booking),
  }
  const history = scheduledItems(missed, ended)
  const hall = history.find(item => item.id === slot.id)
  assert.equal(hall?.type, 'slot')
  assert.deepEqual(hall.sessions.map(session => session.id), ['metadata', 'software-maintenance'])
  assert.equal(hall.open, 0)
  assert.ok(!history.some(item => item.id === 'talk-later'))
})

test('the agenda includes saved sessions and owner presentations across an edition', () => {
  const source = seed.events.find(event => event.id === 'assembly')!
  const event = {
    ...source, sessions: source.sessions.map(session => ({
      ...session, interested: session.id === 'public-research' ? ['noor', 'mira']
        : session.id === 'citations' ? ['noor'] : [session.ownerId],
      speakerCredits: session.id === 'public-research' || session.id === 'metadata' ? 'noor' : '',
    })),
  }
  for (const now of [fixtureNow, Date.parse('2027-09-18T12:00:00Z')]) {
    const programme = scheduledItems(event, now)
    const items = agendaSchedule(programme, event.bookings, 'noor')
    const sessions = items.flatMap(item => item.type === 'slot' ? item.sessions.map(session => session.id) : [])
    assert.deepEqual(sessions, ['public-research', 'citations'])
    const ownSessions = agendaSchedule(programme, event.bookings, 'mira')
      .flatMap(item => item.type === 'slot' ? item.sessions.map(session => session.id) : [])
    assert.deepEqual(ownSessions, ['public-research'])
    assert.equal(items.some(item => item.id === 'poster-first'), false)
  }
})

test('missed and released presentations leave the personal timetable', () => {
  const source = seed.events.find(event => event.id === 'assembly')!
  const saved = {
    ...source, sessions: source.sessions.map(session => session.id === 'software-maintenance' || session.id === 'metadata'
      ? { ...session, speakerCredits: 'noor', interested: [session.ownerId, 'noor'] }
      : { ...session, speakerCredits: '', interested: [session.ownerId] }),
  }
  const before = agendaSchedule(scheduledItems(saved), saved.bookings, 'noor')
    .flatMap(item => item.type === 'slot' ? item.sessions.map(session => session.id) : [])
  assert.deepEqual(before, ['metadata', 'software-maintenance'])
  const event = {
    ...saved, bookings: saved.bookings.filter(booking => booking.sessionId !== 'software-maintenance').map(booking =>
      booking.sessionId === 'metadata' ? { ...booking, missed: true as const } : booking),
  }
  const items = agendaSchedule(scheduledItems(event), event.bookings, 'noor')
  assert.ok(items.every(item => item.type === 'block'))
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
