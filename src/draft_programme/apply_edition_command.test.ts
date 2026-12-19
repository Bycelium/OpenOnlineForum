import assert from 'node:assert/strict'
import test from 'node:test'
import type { Round, Slot } from '../view_programme/model.ts'
import { editionStage } from '../plan_edition/edition_stage.ts'
import { roomDestination } from '../plan_edition/edition_venue.ts'
import { previewProgramme } from './preview_programme.ts'
import { applyCommand, booking, bookingProblem, firstRound, gathering, instant, organize, range, slot } from '../../tests/fixtures/forum.ts'

test('an organizer can draft and publish quarter-hour programme items on freely chosen UTC dates', () => {
  const planning = organize(gathering(), { type: 'begin-planning' })
  const initial = firstRound()
  const round = {
    blocks: [initial.blocks[0], { ...initial.blocks[1], ...range('06:30', '06:45', '17') }],
    slots: [{ ...initial.slots[0], ...range('06:15', '06:30', '17') }],
  }
  const draft = organize(planning, { type: 'draft', round })
  assert.deepEqual(draft.draft, round)
  assert.deepEqual(organize(draft, { type: 'publish', meetingUrl: 'https://example.org/forum' }).published, round)
})

test('draft undo rejects stale writes and a parallel split saves its new room atomically', () => {
  const planning = organize(gathering(), { type: 'begin-planning' })
  const original = organize(planning, { type: 'draft', round: firstRound() })
  const newRoom = { id: 'west', name: 'West', kind: 'room', formats: ['talk'], destination: '' } as const
  const parallel = { ...original.draft, slots: [...original.draft.slots, slot('copy', 'west')] }
  const split = { type: 'draft', round: parallel, expected: original.draft,
    newRoom: { ...newRoom, formats: [...newRoom.formats] } } as const
  const result = organize(original, split)
  assert.deepEqual(result.draft, parallel)
  assert.deepEqual(result.rooms.at(-1), newRoom)
  assert.throws(() => organize(original, { ...split, round: { ...parallel, slots: [...parallel.slots, slot('invalid', 'missing')] } }), /Select a room/)
  assert.equal(original.rooms.length, 3)
  assert.throws(() => organize(result, { type: 'draft', round: original.draft, expected: original.draft }), /draft changed/)
  const undone = organize(result, { type: 'draft', round: original.draft, expected: parallel })
  assert.deepEqual(undone.draft, original.draft)
  assert.deepEqual(undone.rooms, result.rooms)
})

test('starting planning adds a standard Main stage only when the edition has no rooms', () => {
  const event = { ...gathering(), rooms: [] }
  const command = { type: 'begin-planning' } as const
  const planning = organize(event, command)
  assert.equal(planning.phase, 'planning')
  assert.equal(planning.rooms.length, 1)
  const [stage] = planning.rooms
  assert.ok(stage.id)
  assert.deepEqual(stage, { id: stage.id, name: 'Main stage', kind: 'room', formats: ['talk', 'panel', 'workshop'], destination: '' })
  assert.deepEqual(event.rooms, [])
  assert.throws(() => organize(planning, command), /current phase/)
  const customRooms = gathering().rooms.slice(-1)
  assert.deepEqual(organize({ ...event, rooms: customRooms }, command).rooms, customRooms)
})

test('publishing validates room compatibility, capacity, global boundaries and room contention atomically', () => {
  const planning = organize(gathering(), { type: 'begin-planning' })
  const candidate = firstRound()
  const save = (round: Round) => organize(planning, { type: 'draft', round })
  assert.equal(save(candidate).published.slots.length, 0)
  assert.throws(() => save({ ...candidate, slots: [slot('bad', 'hall')] }), /support/)
  assert.throws(() => save({ ...candidate, slots: [{ ...slot('bad'), capacity: 2 }] }), /one session/)
  const publish = (round: Round) => organize(save(round), { type: 'publish', meetingUrl: 'https://example.org/forum' })
  assert.throws(() => publish({ ...candidate, blocks: candidate.blocks.slice(0,1) }), /Add a conclusion/)
  assert.throws(() => publish({ ...candidate, slots: [slot('clash', 'main', '14:45', '15:15')] }), /“Welcome” overlaps/)
  assert.throws(() => publish({ ...candidate, slots: [...candidate.slots, slot('duplicate room')] }), /Two slots overlap in Main/)
  const withBreak = structuredClone(candidate)
  withBreak.blocks.push({ ...range('16:15', '16:30'), id: 'break', kind: 'break', title: 'Break' })
  assert.throws(() => publish(withBreak), /Move the conclusion after/)
  const beforeOpening = { ...candidate, blocks: [...candidate.blocks,
    { ...range('14:15', '14:30'), id: 'early-break', kind: 'break' as const, title: 'Early break' }] }
  assert.throws(() => publish(beforeOpening), /Move the opening to the start of the programme/)
  assert.equal(publish(candidate).phase, 'booking')
})

test('planning preview keeps incomplete and conflicting drafts editable and reports the publish blockers', () => {
  const planning = organize(gathering(), { type: 'begin-planning' })
  const empty = previewProgramme(planning)
  assert.deepEqual(empty, { round: planning.draft, problems: ['Add an opening, a room slot, and a conclusion to publish.'] })
  assert.throws(() => organize(planning, { type: 'publish' }), { message: empty.problems[0] })

  const candidate = firstRound()
  candidate.slots.push(slot('duplicate room'), slot('early', 'east', '14:45', '15:00'))
  candidate.blocks.push(
    { id: 'open-again', title: 'Another opening', kind: 'opening', ...range('14:00', '14:15') },
    { id: 'close-again', title: 'Another conclusion', kind: 'closing', ...range('17:00', '17:15') },
  )
  const event = organize(planning, { type: 'draft', round: candidate })
  const preview = previewProgramme(event)
  assert.deepEqual(preview.round, candidate)
  assert.ok(preview.problems.some(problem => /^Keep one opening/.test(problem)))
  assert.ok(preview.problems.some(problem => /^Keep one conclusion/.test(problem)))
  assert.ok(preview.problems.some(problem => /“Welcome”.*East.*14 Nov at 14:45 UTC/.test(problem)))
  assert.ok(preview.problems.some(problem => /Two slots overlap in Main.*14 Nov at 15:00 UTC/.test(problem)))
  assert.throws(() => organize(event, { type: 'publish' }), { message: preview.problems[0] })
  assert.deepEqual(event.published, { slots: [], blocks: [] })

  const corrected = organize(event, { type: 'draft', round: firstRound() })
  const ready = previewProgramme(corrected)
  assert.deepEqual(ready.problems, [])
  assert.deepEqual(organize(corrected, { type: 'publish', meetingUrl: 'https://example.org/forum' }).published, ready.round)
})

test('additional capacity publishes together, preserves bookings, and moves closing to the final day', () => {
  const initial = booking()
  let event = organize(initial, { type: 'begin-extension' })
  event = applyCommand(event, 'amy', { type: 'book', sessionId: 'a', slotId: 'first' })
  const extra = { ...slot('extra'), ...range('12:00', '13:00', '15') }
  event = organize(event, { type: 'draft', round: { slots: [extra], blocks: [] } })
  assert.match(bookingProblem(event, 'ben', 'b', extra.id)!, /published/)
  assert.deepEqual(event.published.blocks, initial.published.blocks)
  const preview = previewProgramme(event)
  assert.deepEqual(preview.problems, [])
  assert.deepEqual(preview.round.slots, [...initial.published.slots, extra])
  assert.equal(preview.round.blocks.find(b => b.id === 'close')!.start, instant('13:00', '15'))
  const next = organize(event, { type: 'publish' })
  assert.deepEqual(next.published, preview.round)
  assert.deepEqual(next.bookings, event.bookings)
  assert.deepEqual(next.draft, { slots: [], blocks: [] })
  assert.equal(next.published.blocks.find(b => b.id === 'close')!.end, instant('13:15', '15'))
  assert.equal(bookingProblem(next, 'ben', 'b', extra.id), null)
})

test('extension previews compare additions with published items and move the conclusion after a later slot', () => {
  const event = organize(booking(), { type: 'begin-extension' })
  const save = (...slots: Slot[]) => organize(event, { type: 'draft', round: { slots, blocks: [] } })
  const clash = save(slot('clash', 'main', '15:30', '16:00'))
  const conflict = previewProgramme(clash)
  assert.deepEqual(conflict.round.slots, [...event.published.slots, ...clash.draft.slots])
  assert.match(conflict.problems[0], /Two slots overlap in Main.*15:30 UTC/)
  assert.throws(() => organize(clash, { type: 'publish' }), { message: conflict.problems[0] })

  const late = save(slot('late', 'main', '17:45', '18:00'))
  const projected = previewProgramme(late)
  assert.deepEqual(projected.round.blocks.find(block => block.kind === 'closing'), {
    id: 'close', kind: 'closing', title: 'Conclusion', ...range('18:00', '18:15'),
  })
  assert.deepEqual(projected.problems, [])
  assert.deepEqual(organize(late, { type: 'publish' }).published, projected.round)
})

test('an explicit extension conclusion keeps the published ID and exposes duplicate or early replacements', () => {
  const event = organize(booking(), { type: 'begin-extension' })
  const replacement = { id: 'replacement', kind: 'closing' as const, title: 'Final words', ...range('16:30', '16:45') }
  const save = (...blocks: Round['blocks']) => organize(event, { type: 'draft', round: { slots: [], blocks } })

  const updated = save(replacement)
  const preview = previewProgramme(updated)
  assert.deepEqual(preview.problems, [])
  assert.deepEqual(preview.round.blocks.filter(block => block.kind === 'closing'), [{ ...replacement, id: 'close' }])
  assert.deepEqual(organize(updated, { type: 'publish' }).published, preview.round)

  const duplicate = { ...replacement, id: 'extra-close', ...range('17:00', '17:15') }
  const duplicated = save(replacement, duplicate)
  const duplicatedPreview = previewProgramme(duplicated)
  assert.deepEqual(duplicatedPreview.round.blocks.filter(block => block.kind === 'closing').map(block => block.id), ['close', 'extra-close'])
  assert.match(duplicatedPreview.problems[0], /Keep one conclusion/)
  assert.throws(() => organize(duplicated, { type: 'publish' }), { message: duplicatedPreview.problems[0] })

  const early = save({ ...replacement, ...range('15:45', '16:00') })
  const earlyPreview = previewProgramme(early)
  assert.match(earlyPreview.problems[0], /at or after its published start on.*16:00 UTC/)
  assert.throws(() => organize(early, { type: 'publish' }), { message: earlyPreview.problems[0] })
})

test('an empty capacity round can end without changing bookings', () => {
  let event = organize(booking(), { type: 'begin-extension' })
  event = applyCommand(event, 'amy', { type: 'book', sessionId: 'a', slotId: 'first' })
  const end = { type: 'end-empty-extension' } as const
  const preview = previewProgramme(event)
  assert.deepEqual(preview.round, event.published)
  assert.throws(() => organize(event, { type: 'publish' }), { message: preview.problems[0] })
  assert.throws(() => applyCommand(event, 'amy', end), /organizer/)
  const withDraft = organize(event, { type: 'draft', round: { slots: [{ ...slot('extra'), ...range('12:00', '13:00', '15') }], blocks: [] } })
  assert.throws(() => organize(withDraft, end), /Remove the draft programme items/)
  assert.deepEqual(organize(event, end), { ...event, phase: 'booking' })
})

test('publication saves a valid venue link and opening uses programme room names by default', () => {
  const gatheringEvent = gathering()
  const posterHall = gatheringEvent.rooms.find(room => room.id === 'hall')!
  const planning = organize({ ...gatheringEvent, rooms: [posterHall] }, { type: 'begin-planning' })
  const round = firstRound()
  const posterOnly = { ...round, slots: round.slots.filter(item => item.format === 'poster') }
  const draft = organize(planning, { type: 'draft', round: posterOnly })
  assert.throws(() => organize(draft, { type: 'publish' }), /HTTP or HTTPS/)
  assert.throws(() => organize(draft, { type: 'publish', meetingUrl: 'javascript:alert(1)' }), /HTTP or HTTPS/)
  const published = organize(draft, { type: 'publish', meetingUrl: '  https://example.org/forum  ' })
  assert.equal(published.meetingUrl, 'https://example.org/forum')
  assert.equal(roomDestination(published.rooms[0]), posterHall.name)
  const opening = Date.parse(round.blocks[0].start)
  assert.equal(editionStage(published, opening - 1), 'confirmed')
  assert.equal(editionStage(published, opening), 'live')
  assert.equal(published.phase, 'booking')
})

test('parallel room destinations are distinct at publication and before opening', () => {
  let planning = organize(gathering(), { type: 'begin-planning' })
  planning = organize(planning, { type: 'map-room', roomId: 'main', destination: 'North Wing' })
  planning = organize(planning, { type: 'map-room', roomId: 'east', destination: 'north wing' })
  const draft = organize(planning, { type: 'draft', round: firstRound() })
  const publish = { type: 'publish', meetingUrl: 'https://example.org/forum' } as const
  assert.throws(() => organize(draft, publish), /North Wing/)
  const corrected = organize(draft, { type: 'map-room', roomId: 'east', destination: '' })
  const published = organize(corrected, publish)
  assert.equal(roomDestination(published.rooms[1]), 'East')
  assert.throws(() => organize(published, { type: 'map-room', roomId: 'east', destination: 'north wing' }), /North Wing/)
  const remapped = organize(published, { type: 'map-room', roomId: 'east', destination: 'East Wing' })
  assert.equal(roomDestination(remapped.rooms[1]), 'East Wing')
})
