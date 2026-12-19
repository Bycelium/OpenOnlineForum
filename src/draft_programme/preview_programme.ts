import type { Format } from '../open_forum/model.ts'
import { checkInterval, conferenceTimeZone, formatDate, formatTime, overlaps } from '../time.ts'
import { nonempty, requireValue } from '../validation.ts'
import type { ForumEvent, GlobalBlock, Round, Slot } from '../view_programme/model.ts'
import { checkRoomSlot } from './configure_rooms.ts'

export const defaultSlotDurations: Record<Format, number> = {
  talk: 30 * 60_000, panel: 45 * 60_000, workshop: 45 * 60_000, poster: 60 * 60_000,
}

export function programmeHasEnded(event: ForumEvent, now = Date.now()) {
  const items = [...event.published.slots, ...event.published.blocks]
  return items.length > 0 && items.every(item => Date.parse(item.end) <= now)
}

function programmeTime(instant: string) {
  return `${formatDate(instant, conferenceTimeZone)} at ${formatTime(instant, conferenceTimeZone)} UTC`
}

function programmeItemName(event: ForumEvent, item: GlobalBlock | Slot) {
  if ('title' in item) return `“${item.title}”`
  const room = event.rooms.find(room => room.id === item.roomId)
  return room ? `the ${item.format} slot in ${room.name}` : `the ${item.format} slot`
}

export function validateItems(event: ForumEvent, round: Round): void {
  const ids = new Set<string>()
  for (const item of [...round.slots, ...round.blocks]) {
    requireValue(item.id.trim() && !ids.has(item.id), 'Every programme item needs a unique ID.')
    ids.add(item.id)
    checkInterval(item)
  }
  for (const slot of round.slots) checkRoomSlot(event, slot)
  for (const block of round.blocks) {
    requireValue(['opening', 'closing', 'plenary', 'break'].includes(block.kind), 'Choose a global block type.')
    nonempty(block.title, 'a title for every global block')
  }
}

function programmeProblems(event: ForumEvent, round: Round): string[] {
  try {
    validateItems(event, round)
  } catch (error) {
    if (error instanceof Error) return [error.message]
    throw error
  }

  const problems: string[] = []
  const openings = round.blocks.filter(block => block.kind === 'opening')
  const conclusions = round.blocks.filter(block => block.kind === 'closing')
  const missing = [!openings.length && 'an opening', !round.slots.length && 'a room slot', !conclusions.length && 'a conclusion']
    .filter(label => label !== false)
  if (missing.length) problems.push(`Add ${new Intl.ListFormat('en').format(missing)} to publish.`)
  if (openings.length > 1) problems.push('Keep one opening. Change or remove the extra openings.')
  if (conclusions.length > 1) problems.push('Keep one conclusion. Change or remove the extra conclusions.')

  for (const [index, block] of round.blocks.entries()) {
    const conflict = round.slots.find(other => overlaps(block, other)) ??
      round.blocks.slice(index + 1).find(other => overlaps(block, other))
    if (conflict) {
      const when = programmeTime(Date.parse(block.start) < Date.parse(conflict.start) ? conflict.start : block.start)
      problems.push(`“${block.title}” overlaps ${programmeItemName(event, conflict)} on ${when}. Move one of these items.`)
    }
  }

  for (const room of event.rooms) {
    const slots = round.slots.filter(slot => slot.roomId === room.id)
    for (const [index, slot] of slots.entries()) {
      const conflict = slots.slice(index + 1).find(other => overlaps(slot, other))
      if (!conflict) continue
      const when = programmeTime(Date.parse(slot.start) < Date.parse(conflict.start) ? conflict.start : slot.start)
      problems.push(`Two slots overlap in ${room.name} on ${when}. Move one slot to another time or room.`)
      break
    }
  }

  const items = [...round.slots, ...round.blocks]
  if (openings.length === 1 && items.some(item => Date.parse(item.start) < Date.parse(openings[0].start))) {
    problems.push('Move the opening to the start of the programme.')
  }
  if (conclusions.length === 1 && items.some(item => Date.parse(item.end) > Date.parse(conclusions[0].end))) {
    problems.push('Move the conclusion after the other items.')
  }
  return problems
}

export function previewProgramme(event: ForumEvent): { round: Round; problems: string[] } {
  if (event.phase === 'planning') return { round: event.draft, problems: programmeProblems(event, event.draft) }
  if (event.phase !== 'extension') return { round: event.published, problems: [] }
  if (!event.draft.slots.length && !event.draft.blocks.length) {
    return { round: event.published, problems: ['Add a programme item to publish additions, or end the empty extension.'] }
  }

  const slots = [...event.published.slots, ...event.draft.slots]
  const existingConclusion = event.published.blocks.find(block => block.kind === 'closing')
  if (!existingConclusion) {
    return { round: { slots, blocks: [...event.published.blocks, ...event.draft.blocks] },
      problems: ['The published programme needs a conclusion before additions can be published.'] }
  }

  const [replacement, ...extraConclusions] = event.draft.blocks.filter(block => block.kind === 'closing')
  const blocks = [...event.published.blocks, ...event.draft.blocks].filter(block => block.kind !== 'closing')
  const problems: string[] = []
  let conclusion = existingConclusion
  if (replacement) {
    conclusion = { ...replacement, id: existingConclusion.id }
    if (Date.parse(conclusion.start) < Date.parse(existingConclusion.start)) {
      problems.push(`Schedule the conclusion at or after its published start on ${programmeTime(existingConclusion.start)}.`)
    }
  } else {
    const start = Date.parse(conclusion.start)
    const duration = Date.parse(conclusion.end) - start
    const latest = [...slots, ...blocks].reduce((end, item) => Math.max(end, Date.parse(item.end)), start)
    if (latest > start && duration > 0) {
      conclusion = { ...conclusion, start: new Date(latest).toISOString(), end: new Date(latest + duration).toISOString() }
    }
  }
  const round = { slots, blocks: [...blocks, conclusion, ...extraConclusions] }
  return { round, problems: [...problems, ...programmeProblems(event, round)] }
}

function matchingDraftItems<T extends GlobalBlock | Slot>(items: T[], expected: T[]) {
  if (items.length !== expected.length) return false
  const previous = new Map(expected.map(item => [item.id, item]))
  return items.every(item => {
    const match = previous.get(item.id)
    return match && Object.keys(item).length === Object.keys(match).length &&
      Object.entries(item).every(([key, value]) => match[key as keyof T] === value)
  })
}

export function draftMatches(round: Round, expected: Round) {
  return matchingDraftItems(round.slots, expected.slots) && matchingDraftItems(round.blocks, expected.blocks)
}
