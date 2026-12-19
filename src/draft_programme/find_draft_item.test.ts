import assert from 'node:assert/strict'
import { test } from 'node:test'
import { previewProgramme } from './preview_programme.ts'
import type { ForumEvent, GlobalBlock, Slot } from '../view_programme/model.ts'
import { seed } from '../../demo/seed_demo.ts'
import { draftBlockKinds, draftChoices, draftItemAt, draftProblem } from './find_draft_item.ts'

const january = seed.events.find(event => event.id === 'january')!
const assembly = seed.events.find(event => event.id === 'assembly')!

function planning(): ForumEvent {
  return { ...january, phase: 'planning', rooms: assembly.rooms, draft: { slots: [], blocks: [] } }
}

function at(clock: string) {
  return `2027-01-11T${clock}:00.000Z`
}

function slot(id: string, start: string, end: string, roomId = 'assembly-room'): Slot {
  return { id, roomId, format: 'talk', capacity: 1, start: at(start), end: at(end) }
}

function block(kind: GlobalBlock['kind'], start: string, end: string): GlobalBlock {
  return { id: kind, kind, title: kind, start: at(start), end: at(end) }
}

test('free UTC dates allow a slot to continue past midnight', () => {
  const event = planning()
  const crossMidnight = draftItemAt(event, 'workshop', Date.parse(at('23:45')), Date.parse('2027-01-12T01:15Z'), 'field-station')
  assert.equal(draftProblem(event, crossMidnight), null)
  assert.equal(draftProblem(event, { ...crossMidnight, end: '2027-02-01T01:15Z' }), null)
  assert.match(draftProblem(event, { ...crossMidnight, start: at('23:05') })!, /15-minute boundaries/)
})

test('calendar creation uses the chosen interval, with defaults for click placement', () => {
  const event = planning()
  const start = Date.parse(at('12:00'))
  assert.deepEqual(draftItemAt(event, 'opening', start), {
    id: 'preview', title: 'Opening', kind: 'opening', start: at('12:00'), end: at('12:15'),
  })
  assert.deepEqual(draftItemAt(event, 'poster', start), {
    id: 'preview', roomId: 'poster-gallery', format: 'poster', capacity: 6, start: at('12:00'), end: at('13:00'),
  })

  event.draft.blocks.push({ ...block('opening', '12:00', '12:15'), id: 'preview' })
  const talk = draftItemAt(event, 'talk', Date.parse(at('12:15')), Date.parse(at('13:00')))
  assert.deepEqual(talk, { ...slot('preview-preview', '12:15', '13:00') })
  assert.equal(draftProblem(event, talk), null)
  assert.match(draftProblem(event, draftItemAt(event, 'talk', start, undefined, 'poster-gallery'))!, /does not support/)
  assert.match(draftProblem(event, draftItemAt({ ...event, rooms: [] }, 'poster', start))!, /Choose a room/)
  assert.match(draftProblem(event, { ...draftItemAt(event, 'poster', start), capacity: 0 })!, /positive whole number/)
  assert.match(draftProblem(event, draftItemAt(event, 'opening', Date.parse(at('15:00'))))!, /one opening/)
  assert.deepEqual(draftBlockKinds(event), ['break', 'plenary', 'closing'])
})

test('contextual choices use the selected room, exact draws, and available global events', () => {
  const event = planning()
  const start = Date.parse(at('13:00'))
  event.draft.slots.push(slot('other-room', '13:15', '13:45', 'methods-lab'))
  const { blocks, slots } = draftChoices(event, 'assembly-room', start, Date.parse(at('13:15')))
  assert.deepEqual(slots.map(item => 'format' in item && item.format), ['talk', 'panel'])
  assert.ok([...blocks, ...slots].every(item => item.end === at('13:15')))
  assert.deepEqual(draftChoices(event, 'assembly-room', start).blocks.map(item => 'kind' in item && item.kind), ['opening', 'break', 'closing'])
  assert.deepEqual(draftChoices(event, 'poster-gallery', start).slots.map(item => 'format' in item && item.format), ['poster'])
})

test('a split copies timing into a free compatible room and rejects same-room and event-wide conflicts', () => {
  const event = planning()
  const original = slot('first', '13:00', '13:30')
  const parallel = { ...original, id: 'parallel', roomId: 'methods-lab' }
  event.draft.slots.push(original)
  event.draft.blocks.push(block('break', '13:30', '13:45'))
  assert.equal(draftProblem(event, parallel), null)
  assert.equal(draftProblem(event, original), null)
  assert.match(draftProblem(event, { ...parallel, roomId: original.roomId })!, /already has a slot/)
  assert.match(draftProblem(event, { ...parallel, roomId: 'field-station' })!, /does not support/)
  assert.match(draftProblem(event, { ...parallel, end: at('13:45') })!, /uses all rooms/)
  assert.match(draftProblem(event, block('plenary', '13:15', '13:30'))!, /A room slot runs/)
})

test('moving a legacy overlapping draft can repair its placement while unrelated conflicts remain', () => {
  const event = planning()
  const first = slot('first', '13:00', '13:30')
  event.draft.slots.push(first, slot('second', '13:15', '13:45'), slot('third', '13:15', '13:45'))
  assert.match(draftProblem(event, first)!, /already has a slot/)
  assert.equal(draftProblem(event, { ...first, roomId: 'methods-lab' }), null)
  assert.equal(draftProblem(event, { ...first, start: at('13:45'), end: at('14:15') }), null)
  assert.equal(draftProblem(event, { ...first, start: at('14:00'), end: at('14:15') }), null)
})

test('extensions keep published entries locked and project later additions with the original conclusion ID', () => {
  const event: ForumEvent = { ...assembly, phase: 'extension', draft: { blocks: [], slots: [] } }
  const publishedConclusion = event.published.blocks.find(block => block.kind === 'closing')!
  const later = Date.parse('2027-09-17T16:15Z')
  const addition = { ...draftItemAt(event, 'talk', later) as Slot, id: 'addition' }
  assert.match(draftProblem(event, { ...event.published.slots[0], start: '2027-09-17T16:15Z' })!, /Published items are locked/)
  assert.match(draftProblem(event, publishedConclusion)!, /Published items are locked/)
  assert.match(draftProblem(event, { ...addition, start: '2027-09-17T13:45Z', end: '2027-09-17T14:15Z' })!, /already has a slot/)
  assert.equal(draftProblem(event, addition), null)

  event.draft.slots.push(addition)
  const projected = previewProgramme(event)
  assert.deepEqual(projected.problems, [])
  assert.deepEqual(projected.round.blocks.find(block => block.kind === 'closing'), {
    ...publishedConclusion, start: '2027-09-17T16:45:00.000Z', end: '2027-09-17T17:15:00.000Z',
  })

  const replacement = draftItemAt(event, 'closing', Date.parse('2027-09-17T18:00Z')) as GlobalBlock
  assert.equal(replacement.title, publishedConclusion.title)
  assert.equal(replacement.end, '2027-09-17T18:30:00.000Z')
  assert.match(draftProblem(event, { ...replacement, start: '2027-09-17T15:45Z' })!, /published start/)
  assert.equal(draftProblem(event, replacement), null)
  event.draft.blocks.push(replacement)
  assert.equal(previewProgramme(event).round.blocks.find(block => block.kind === 'closing')?.id, publishedConclusion.id)
  assert.match(draftProblem(event, { ...addition, start: '2027-09-17T18:00Z', end: '2027-09-17T18:30Z' })!, /uses all rooms/)

  const legacyReplacement = { ...replacement, id: publishedConclusion.id }
  event.draft.blocks = [legacyReplacement]
  assert.equal(draftProblem(event, { ...legacyReplacement, end: '2027-09-17T18:45Z' }), null)
})
