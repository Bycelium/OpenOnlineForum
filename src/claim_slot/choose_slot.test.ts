import assert from 'node:assert/strict'
import { test } from 'node:test'
import { seed } from '../../demo/seed_demo.ts'
import { withForumSessions } from '../open_forum/project_sessions.ts'
import { scheduledItems as readSchedule } from '../view_programme/lay_out_programme.ts'
import { proposalsForSlot as findProposals, slotChoices as findChoices } from './choose_slot.ts'

const time = (clock: string) => `2027-09-16T${clock}:00Z`
const fixtureNow = Date.parse(time('12:00'))
const proposalsForSlot: typeof findProposals = (event, actor, slotId, now = fixtureNow, editions) =>
  findProposals(event, actor, slotId, now, editions)
const scheduledItems: typeof readSchedule = (event, now = fixtureNow) => readSchedule(event, now)
const slotChoices: typeof findChoices = (event, availability, actor, proposal) => findChoices(event, availability, actor, proposal, fixtureNow)

test('talk choices keep the current booking and show audience overlap for an open parallel slot', () => {
  const edition = seed.events.find(event => event.id === 'assembly')!
  const forum = seed.forums.find(item => item.editionIds.includes(edition.id))!
  const event = withForumSessions(edition, forum)
  const booked = event.sessions.find(session => session.id === 'public-research')!
  const waiting = event.sessions.find(session => session.id === 'replication-credit')!

  assert.deepEqual(slotChoices(event, seed.availability, 'mira', booked).get('talk-first'), { kind: 'current' })
  assert.equal(slotChoices(event, seed.availability, 'jules', waiting).size, 0)
  const choices = slotChoices(event, seed.availability, 'mira', waiting)
  const parallel = choices.get('talk-second-day-parallel')
  assert.equal(parallel?.kind, 'available')
  assert.deepEqual(parallel.audience.conflicts, [{ sessionId: 'citations', title: 'How fields make progress', count: 3 }])
  const later = choices.get('talk-later')
  assert.equal(later?.kind, 'available')
  assert.equal(later.audience.full, 4)
  assert.equal(choices.has('panel-first'), false)

  const sessions = event.sessions.map(session => session.id === 'citations' ? { ...session, speakerCredits: 'mira' } : session)
  assert.equal(slotChoices({ ...event, sessions }, seed.availability, 'mira', waiting).get('talk-second-day-parallel')?.kind, 'available')
  const sameOwner = sessions.map(session => session.id === 'citations' ? { ...session, ownerId: 'mira' } : session)
  assert.equal(slotChoices({ ...event, sessions: sameOwner }, seed.availability, 'mira', waiting).get('talk-second-day-parallel')?.kind, 'blocked')
})

test('poster slot entry allows a new poster while places remain and excludes posters already in the hall', () => {
  const edition = seed.events.find(event => event.id === 'assembly')!
  const forum = seed.forums.find(item => item.editionIds.includes(edition.id))!
  const event = withForumSessions(edition, forum)
  const booked = event.sessions.find(session => session.id === 'metadata')!
  const waiting = { ...booked, id: 'another-poster', ownerId: 'asha' }
  const candidateEvent = { ...event, sessions: [...event.sessions, waiting] }
  assert.deepEqual(proposalsForSlot(candidateEvent, 'asha', 'poster-first'), [waiting])
  assert.deepEqual(proposalsForSlot(candidateEvent, 'lea', 'poster-first'), [])

  const slots = event.published.slots.map(slot => slot.id === 'poster-first' ? { ...slot, capacity: 2 } : slot)
  const full = { ...candidateEvent, published: { ...event.published, slots } }
  assert.deepEqual(proposalsForSlot(full, 'asha', 'poster-first'), [])
  assert.deepEqual(slotChoices(full, seed.availability, 'lea', booked).get('poster-first'), { kind: 'current' })
  const schedule = scheduledItems(full).find(item => item.id === 'poster-first')
  assert.equal(schedule?.type, 'slot')
  assert.equal(schedule.open, 0)
})

test('new slot choices include unplanned proposals and exclude bookings in any edition', () => {
  const edition = seed.events.find(event => event.id === 'assembly')!
  const forum = seed.forums.find(item => item.editionIds.includes(edition.id))!
  const event = withForumSessions(edition, forum)
  const waiting = event.sessions.find(session => session.id === 'replication-credit')!
  const second = { ...waiting, id: 'second-talk' }
  const missed = { ...waiting, id: 'missed-talk' }
  const past = { ...waiting, id: 'past-talk' }
  const planned = { ...waiting, id: 'planned-talk' }
  const candidateEvent = { ...event, sessions: [...event.sessions, second, missed, past, planned] }
  const earlierSlot = { ...event.published.slots[0], id: 'earlier-talk', start: time('10:30'), end: time('11:00') }
  const otherEdition = {
    ...candidateEvent, id: 'other-edition', published: { ...event.published, slots: [...event.published.slots, earlierSlot] },
    bookings: [
      { sessionId: planned.id, slotId: 'talk-first' },
      { sessionId: past.id, slotId: earlierSlot.id },
      { sessionId: missed.id, slotId: earlierSlot.id, missed: true as const },
    ],
  }

  assert.deepEqual(proposalsForSlot(candidateEvent, 'mira', 'talk-later', fixtureNow, [candidateEvent, otherEdition]),
    [waiting, second, missed])
})
