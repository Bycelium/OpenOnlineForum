import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Availability } from '../share_availability/model.ts'
import type { Booking, ForumEvent } from '../view_programme/model.ts'
import type { Forum, Session } from '../open_forum/model.ts'
import type { Interval } from '../time.ts'
import { indexPlannerAvailability } from './check_planner_availability.ts'

const at = (clock: string, day = '11') => `2027-01-${day}T${clock}:00.000Z`
const time = (clock: string, day?: string) => Date.parse(at(clock, day))
const range = (start: string, end: string, day?: string): Interval => ({ start: at(start, day), end: at(end, day) })
const now = time('00:00', '10')

function proposal(id: string, format: Session['format'], ownerId = id): Session {
  return { id, title: id, format, ownerId, description: '', speakerCredits: '', interested: [], comments: [] }
}

function edition(id: string, sessions: Session[], entries: [Booking, Interval][] = []): ForumEvent {
  return {
    id, phase: 'planning', organizerIds: [], meetingUrl: '', rooms: [], sessions,
    sessionIds: sessions.map(session => session.id), bookings: entries.map(([booking]) => booking),
    published: {
      blocks: [],
      slots: entries.map(([booking, interval]) => ({
        ...interval, id: booking.slotId, roomId: 'stage', format: 'talk', capacity: 1,
      })),
    },
    draft: { slots: [], blocks: [] },
  }
}

function forum(sessions: Session[], editionIds: string[] = []): Forum {
  return { id: 'forum', title: 'Forum', description: '', editionIds, sessions }
}

function confirmed(personId: string, ...ranges: Interval[]): Availability {
  return { personId, ranges, answered: ranges }
}

test('waiting counts are forum-wide and include missed proposals but exclude planned and past proposals', () => {
  const upcoming = proposal('upcoming', 'workshop')
  const past = proposal('past', 'poster')
  const missed = proposal('missed', 'panel')
  const waiting = proposal('waiting', 'talk')
  const unknown = proposal('unknown', 'workshop')
  const currentEdition = edition('current', [upcoming], [
    [{ sessionId: upcoming.id, slotId: 'upcoming-slot' }, range('12:00', '12:45')],
  ])
  const priorEdition = edition('prior', [past, missed], [
    [{ sessionId: past.id, slotId: 'past-slot' }, range('09:00', '10:00', '09')],
    [{ sessionId: missed.id, slotId: 'missed-slot', missed: true }, range('11:00', '11:45', '09')],
  ])
  const otherForum = edition('other', [waiting], [
    [{ sessionId: waiting.id, slotId: 'foreign-slot' }, range('12:00', '12:30')],
  ])
  const index = indexPlannerAvailability(
    forum([upcoming, past, missed, waiting, unknown], ['current', 'prior']), [currentEdition, priorEdition, otherForum],
    [upcoming, past, missed, waiting].map(session => confirmed(session.ownerId, range('12:00', '13:00'))), now,
  )

  assert.deepEqual(index.waiting, { talk: 1, panel: 1, workshop: 1, poster: 0 })
  assert.deepEqual(index.forSlot(time('12:00')), { talk: 1, panel: 1, workshop: 0, poster: 0 })
})

test('periods count each proposal once and slot selections use the usual or exact duration', () => {
  const talk = { ...proposal('talk', 'talk', 'alex'), interested: ['audience'] }
  const talkAgain = proposal('talk-again', 'talk', 'alex')
  const otherTalk = proposal('other-talk', 'talk', 'blair')
  const panel = { ...proposal('panel', 'panel', 'alex'), speakerCredits: 'speaker' }
  const workshop = proposal('workshop', 'workshop', 'alex')
  const poster = proposal('poster', 'poster', 'alex')
  const tentative = proposal('tentative', 'poster')
  const timeRange = range('10:00', '14:00')
  const index = indexPlannerAvailability(forum([talk, talkAgain, otherTalk, panel, workshop, poster, tentative]), [], [
    confirmed('alex', range('10:15', '10:30'), range('10:00', '10:15'), range('13:00', '13:45')),
    confirmed('blair', range('10:15', '11:00')),
    { personId: 'speaker', ranges: [], answered: [timeRange] },
    { personId: 'tentative', ranges: [], answered: [timeRange], tentative: [timeRange] },
  ], now)

  assert.deepEqual(index.waiting, { talk: 3, panel: 1, workshop: 1, poster: 2 })
  assert.deepEqual(index.forPeriod(time('00:00'), time('00:00', '12')), { talk: 3, panel: 1, workshop: 1, poster: 0 })
  assert.deepEqual(index.forPeriod(time('10:00'), time('10:30')), { talk: 2, panel: 0, workshop: 0, poster: 0 })
  assert.deepEqual(index.forSlot(time('10:00')), { talk: 2, panel: 0, workshop: 0, poster: 0 })
  assert.deepEqual(index.forSlot(time('10:15')), { talk: 1, panel: 0, workshop: 0, poster: 0 })
  assert.deepEqual(index.forSlot(time('10:15'), time('10:30')), { talk: 3, panel: 1, workshop: 1, poster: 1 })
  assert.deepEqual(index.forSlot(time('10:00'), time('13:15')), { talk: 0, panel: 0, workshop: 0, poster: 0 })
  assert.deepEqual(index.forSlot(time('13:00')), { talk: 2, panel: 1, workshop: 1, poster: 0 })
})

test('a week can fit a poster across midnight when neither day can', () => {
  const poster = proposal('poster', 'poster')
  const index = indexPlannerAvailability(forum([poster]), [], [
    confirmed(poster.ownerId, { start: at('23:30'), end: at('00:30', '12') }),
  ], now)

  assert.equal(index.forPeriod(time('00:00'), time('00:00', '12')).poster, 0)
  assert.equal(index.forPeriod(time('00:00', '12'), time('00:00', '13')).poster, 0)
  assert.equal(index.forPeriod(time('00:00'), time('00:00', '18')).poster, 1)
  assert.equal(index.forSlot(time('23:30')).poster, 1)
  assert.equal(index.forSlot(time('23:45')).poster, 0)
})

test('period summaries fit sessions at valid quarter-hour starts in legacy availability', () => {
  const talk = proposal('talk', 'talk')
  const index = indexPlannerAvailability(forum([talk]), [], [
    confirmed(talk.ownerId, range('10:05', '10:35'), range('13:05', '13:45')),
  ], now)

  assert.equal(index.forPeriod(time('10:00'), time('11:00')).talk, 0)
  assert.equal(index.forPeriod(time('13:00'), time('14:00')).talk, 1)
})

test('active bookings of the author split available time across editions', () => {
  const talk = proposal('new-talk', 'talk', 'alex')
  const ownTalk = proposal('own-talk', 'talk', 'alex')
  const otherPanel = { ...proposal('other-panel', 'panel'), speakerCredits: 'alex' }
  const anotherTalk = { ...proposal('unrelated', 'talk'), interested: ['alex'] }
  const earlier = edition('earlier', [ownTalk, otherPanel, anotherTalk], [
    [{ sessionId: ownTalk.id, slotId: 'own-slot' }, range('10:15', '10:45')],
    [{ sessionId: otherPanel.id, slotId: 'panel-slot' }, range('11:00', '11:45')],
    [{ sessionId: anotherTalk.id, slotId: 'unrelated-slot' }, range('12:00', '12:30')],
  ])
  const index = indexPlannerAvailability(forum([talk, ownTalk, otherPanel, anotherTalk], [earlier.id]), [earlier], [
    confirmed('alex', range('09:30', '11:15'), range('11:30', '13:00')),
  ], now)

  assert.equal(index.forSlot(time('09:45')).talk, 1)
  assert.equal(index.forSlot(time('10:00')).talk, 0)
  assert.equal(index.forSlot(time('10:45')).talk, 1)
  assert.equal(index.forSlot(time('10:45'), time('11:00')).talk, 1)
  assert.equal(index.forSlot(time('11:30'), time('11:45')).talk, 1)
  assert.equal(index.forSlot(time('11:45')).talk, 1)
  assert.equal(index.forSlot(time('12:00')).talk, 1)
  assert.equal(index.forPeriod(time('10:00'), time('12:00')).talk, 1)
  assert.equal(index.forPeriod(time('10:00'), time('12:15')).talk, 1)
})
