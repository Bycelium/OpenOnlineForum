import assert from 'node:assert/strict'
import test from 'node:test'
import { createDemoSeed, seed } from './seed_demo.ts'
import { withForumSessions } from '../src/open_forum/project_sessions.ts'
import { applyForumCommand, audienceForSlot, bookingProblem } from '../tests/fixtures/forum.ts'

test('every demo proposal includes its author once, including proposals in the archive', () => {
  const demo = createDemoSeed(new Date('2027-01-08'))
  const archive = demo.events.find(event => event.id === 'aligned-incentives-archive')!
  assert.equal(archive.sessions.length, 2)
  for (const session of [...demo.forums.flatMap(forum => forum.sessions), ...archive.sessions]) {
    assert.equal(session.interested.filter(id => id === session.ownerId).length, 1, session.id)
    assert.equal(session.interested.length, new Set(session.interested).size, session.id)
  }
})

test('Mira can claim either demo talk slot with a different audience conflict', () => {
  const event = seed.events.find(edition => edition.id === 'assembly')!
  const forum = seed.forums.find(forum => forum.editionIds.includes(event.id))!
  const preview = withForumSessions(event, forum)
  const proposal = forum.sessions.find(proposal => proposal.id === 'replication-credit')!
  assert.equal(proposal.title, 'Who gets credit for replication?')
  assert.equal(proposal.ownerId, 'mira')
  assert.equal(event.bookings.some(booking => booking.sessionId === proposal.id), false)

  const options = event.published.slots.filter(slot => bookingProblem(preview, 'mira', proposal.id, slot.id) === null)
  assert.deepEqual(options.map(({ start, roomId }) => [start, roomId]), [
    ['2027-09-16T17:00:00Z', 'assembly-room'],
    ['2027-09-17T13:30:00Z', 'methods-lab'],
  ])
  const later = audienceForSlot(preview, seed.availability, proposal.id, options[0].id)
  assert.equal(later.full, 4)
  assert.deepEqual(later.conflicts, [])
  assert.deepEqual(audienceForSlot(preview, seed.availability, proposal.id, options[1].id).conflicts, [
    { sessionId: 'citations', title: 'How fields make progress', count: 3 },
  ])
  for (const slot of options) {
    const updated = applyForumCommand(seed, event.id, 'mira', { type: 'book', sessionId: proposal.id, slotId: slot.id, unplannedOnly: true })
    const booked = updated.events.find(edition => edition.id === event.id)!
    assert.deepEqual(booked.bookings, [...event.bookings, { sessionId: proposal.id, slotId: slot.id }])
    assert.deepEqual(booked.bookings.find(booking => booking.sessionId === 'public-research'), {
      sessionId: 'public-research', slotId: 'talk-first',
    })
  }
})
