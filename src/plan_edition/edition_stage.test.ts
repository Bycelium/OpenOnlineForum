import assert from 'node:assert/strict'
import test from 'node:test'
import { applyCommand, applyForumCommand, booking, firstRound, fixtureNow, forumData, gathering, organize } from '../../tests/fixtures/forum.ts'
import type { Command } from '../open_forum/data.ts'
import { editionStage, isBookingOpen, publicationProblem, publicationWindow } from './edition_stage.ts'
import { programmeOpening } from './label_edition.ts'

const iso = (time: number) => new Date(time).toISOString()
const publish = { type: 'publish', meetingUrl: 'https://example.org/forum' } as const
const planning = () => organize(organize(gathering(), { type: 'begin-planning' }), { type: 'draft', round: firstRound() })

test('publication accepts an opening exactly 28 days away and rejects an elapsed or later opening', () => {
  const draft = planning()
  const opening = programmeOpening(draft.draft)!
  const earliest = opening - publicationWindow
  assert.equal(editionStage(draft, opening), 'draft')
  assert.throws(() => applyCommand(draft, 'organizer', publish, earliest - 1), /next 28 days/)
  assert.throws(() => applyCommand(draft, 'organizer', publish, opening), /future/)

  const published = applyCommand(draft, 'organizer', { ...publish, expected: draft.draft }, earliest)
  assert.equal(editionStage(published, earliest), 'confirmed')
  assert.throws(() => applyCommand(draft, 'organizer', { ...publish, expected: { slots: [], blocks: [] } }, earliest), /draft changed/)
})

test('the opening anchors the final programme limit through every extension', () => {
  const candidate = planning()
  const opening = programmeOpening(candidate.draft)!
  const closing = { ...candidate.draft.blocks[1], start: iso(opening + publicationWindow - 15 * 60_000), end: iso(opening + publicationWindow) }
  const long = organize(candidate, { type: 'draft', round: {
    ...candidate.draft, blocks: [candidate.draft.blocks[0], closing],
  } })
  const published = organize(long, publish)
  const extending = organize(published, { type: 'begin-extension' })
  const shifted = { ...closing, start: closing.end, end: iso(opening + publicationWindow + 15 * 60_000) }
  const additional = organize(extending, { type: 'draft', round: { slots: [], blocks: [shifted] } })
  assert.throws(() => organize(additional, { type: 'publish' }), /within 28 days of its opening/)
  assert.throws(() => organize({ ...long, draft: { ...long.draft, blocks: [long.draft.blocks[0], shifted] } }, publish), /within 28 days of its opening/)
  assert.equal(programmeOpening(published.published), opening)
})

test('one forum can publish the next edition when its previous programme ends', () => {
  const active = booking()
  const draft = { ...planning(), id: 'next' }
  const otherForum = { ...booking(), id: 'another-forum' }
  const end = Date.parse(active.published.blocks[1].end)
  const shift = 24 * 60 * 60 * 1_000
  const next = { ...draft, draft: {
    slots: draft.draft.slots.map(item => ({ ...item, start: iso(Date.parse(item.start) + shift), end: iso(Date.parse(item.end) + shift) })),
    blocks: draft.draft.blocks.map(item => ({ ...item, start: iso(Date.parse(item.start) + shift), end: iso(Date.parse(item.end) + shift) })),
  } }
  const data = forumData(active, otherForum)
  data.events.push({ ...next, sessions: [], sessionIds: [] })
  data.forums[0].editionIds.push(next.id)
  const command = { ...publish, expected: next.draft }
  assert.match(publicationProblem({ ...next, meetingUrl: publish.meetingUrl }, [active, next], fixtureNow) ?? '', /already confirmed or live/)
  assert.throws(() => applyForumCommand(data, next.id, 'organizer', command, end - 1), /already confirmed or live/)
  const anotherActive = { ...otherForum, published: next.draft }
  const separateForum = { ...data, events: data.events.map(item => item.id === anotherActive.id ? anotherActive : item) }
  const updated = applyForumCommand(separateForum, next.id, 'organizer', command, end)
  assert.equal(editionStage(updated.events[0], end), 'past')
  assert.equal(editionStage(updated.events[1], end), 'confirmed')
  assert.equal(editionStage(updated.events[2], end), 'confirmed')
})

test('opening closes schedule edits and requests even in an unfinished extension', () => {
  const event = organize(booking(), { type: 'begin-extension' })
  const opening = programmeOpening(event.published)!
  const end = Date.parse(event.published.blocks[1].end)
  assert.equal(event.bookings.length, 0)
  assert.equal(isBookingOpen(event, opening - 1), true)
  assert.equal(editionStage(event, opening), 'live')
  assert.equal(isBookingOpen(event, opening), false)
  assert.equal(editionStage(event, end), 'past')
  assert.equal(editionStage({ ...event, phase: 'live' }, opening - 1), 'live')
  assert.equal(editionStage({ ...event, phase: 'live' }, end), 'past')

  const data = forumData(event)
  const commands: [string, Command][] = [
    ['organizer', { type: 'end-empty-extension' }], ['organizer', { type: 'begin-extension' }], ['organizer', publish],
    ['organizer', { type: 'meeting', url: 'https://example.org/another' }],
    ['amy', { type: 'request-slots', choice: 'time' }],
    ['amy', { type: 'book', sessionId: 'a', slotId: 'first' }],
    ['amy', { type: 'release', sessionId: 'a' }],
    ['amy', { type: 'set-swap', sessionId: 'a', slotId: 'first', open: true }],
  ]
  for (const [actor, command] of commands) {
    assert.throws(() => applyForumCommand(data, event.id, actor, command, opening), /opened|phase/)
    assert.throws(() => applyForumCommand(data, event.id, actor, command, end), /ended/)
  }
})
