import { defaultSlotDurations } from './preview_programme.ts'
import { formats } from '../open_forum/model.ts'
import type { ForumEvent, GlobalBlock, Slot } from '../view_programme/model.ts'
import type { Format } from '../open_forum/model.ts'
import { checkInterval, overlaps } from '../time.ts'

export { quarterHour } from '../time.ts'

export type DraftItem = GlobalBlock | Slot
export type DraftItemKind = GlobalBlock['kind'] | Format

export const utcDayLength = 24 * 60 * 60_000

const blockKinds = ['opening', 'break', 'plenary', 'closing'] as const
const defaultBlockMinutes: Record<GlobalBlock['kind'], number> = {
  opening: 15, break: 15, plenary: 30, closing: 15,
}

export function isSlotKind(kind: DraftItemKind): kind is Format {
  return (formats as readonly DraftItemKind[]).includes(kind)
}

function canPlaceBlockKind(event: ForumEvent, kind: GlobalBlock['kind'], itemId?: string) {
  if (kind === 'opening' && event.phase === 'extension') return false
  return (kind !== 'opening' && kind !== 'closing') || !event.draft.blocks.some(block => block.kind === kind && block.id !== itemId)
}

export function draftBlockKinds(event: ForumEvent, item?: DraftItem) {
  return blockKinds.filter(kind => (item && 'kind' in item && item.kind === kind) || canPlaceBlockKind(event, kind, item?.id))
}

export function utcDay(time: number) {
  return Math.floor(time / utcDayLength) * utcDayLength
}

export function isoDay(time: number) {
  return new Date(time).toISOString().slice(0, 10)
}

function publishedConclusion(event: ForumEvent) {
  if (event.phase === 'extension') return event.published.blocks.find(block => block.kind === 'closing')
}

export function draftItemAt(event: ForumEvent, kind: DraftItemKind, start: number, end?: number, roomId?: string): DraftItem {
  const ids = new Set([...event.draft.slots, ...event.draft.blocks, ...event.published.slots, ...event.published.blocks]
    .map(item => item.id))
  let id = 'preview'
  while (ids.has(id)) id += '-preview'

  const conclusion = kind === 'closing' ? publishedConclusion(event) : undefined
  const slot = isSlotKind(kind)
  const defaultDuration = slot ? defaultSlotDurations[kind] : defaultBlockMinutes[kind] * 60_000
  const duration = conclusion ? Date.parse(conclusion.end) - Date.parse(conclusion.start) : defaultDuration
  const startDate = new Date(start)
  const endDate = new Date(end ?? start + duration)
  const interval = {
    start: Number.isFinite(startDate.getTime()) ? startDate.toISOString() : '',
    end: Number.isFinite(endDate.getTime()) ? endDate.toISOString() : '',
  }
  if (slot) {
    const room = roomId ?? event.rooms.find(room => room.formats.includes(kind))?.id ?? ''
    return { id, ...interval, roomId: room, format: kind, capacity: kind === 'poster' ? 6 : 1 }
  }
  const title = kind === 'closing' ? conclusion?.title ?? 'Conclusion' : kind[0].toUpperCase() + kind.slice(1)
  return { id, ...interval, kind, title }
}

export function draftProblem(event: ForumEvent, candidate: DraftItem): string | null {
  if (event.phase !== 'planning' && event.phase !== 'extension') return 'Programme editing is unavailable in this phase.'
  const published = [...event.published.slots, ...event.published.blocks]
  const conclusion = publishedConclusion(event)
  // Saved draft replacements can share the published conclusion's ID.
  const editingReplacement = candidate.id === conclusion?.id && 'kind' in candidate && candidate.kind === 'closing' &&
    event.draft.blocks.some(block => block.id === candidate.id && block.kind === 'closing')
  if (!editingReplacement && published.some(item => item.id === candidate.id)) return 'Published items are locked.'

  try {
    checkInterval(candidate)
  } catch (error) {
    if (error instanceof Error) return error.message
    throw error
  }

  if ('format' in candidate) {
    const room = event.rooms.find(room => room.id === candidate.roomId)
    if (!room) return 'Choose a room for this slot.'
    if (!room.formats.includes(candidate.format)) return `${room.name} does not support this format.`
    if (!Number.isSafeInteger(candidate.capacity) || candidate.capacity < 1) return 'Capacity must be a positive whole number.'
    if (candidate.format !== 'poster' && candidate.capacity !== 1) return 'Each talk, panel or workshop slot holds one session.'
  } else {
    if (!candidate.title.trim()) return 'Enter a title.'
    if (!canPlaceBlockKind(event, candidate.kind, candidate.id)) {
      return candidate.kind === 'opening' ? 'The programme can have one opening.' : 'The programme can have one conclusion.'
    }
    if (candidate.kind === 'closing' && conclusion && Date.parse(candidate.start) < Date.parse(conclusion.start)) {
      return 'Place the conclusion at or after its published start.'
    }
  }

  const drafts = [...event.draft.slots, ...event.draft.blocks].filter(item => item.id !== candidate.id)
  // The published conclusion follows additions unless an explicit replacement is in the draft.
  const others = [...drafts, ...published.filter(item => item !== conclusion)]
  const conflict = others.find(item => (
    !('roomId' in candidate) || !('roomId' in item) || item.roomId === candidate.roomId
  ) && overlaps(item, candidate))
  if (!conflict) return null
  if ('kind' in conflict) return `“${conflict.title}” uses all rooms at that time.`
  return 'roomId' in candidate ? 'This room already has a slot at that time.' : 'A room slot runs at that time.'
}

export function draftChoices(event: ForumEvent, roomId: string, start: number, end?: number) {
  const room = event.rooms.find(room => room.id === roomId)
  const slots = (room?.formats ?? []).map(kind => draftItemAt(event, kind, start, end, roomId))
  const blocks = draftBlockKinds(event).map(kind => draftItemAt(event, kind, start, end))
  return {
    slots: slots.filter(item => !draftProblem(event, item)),
    blocks: blocks.filter(item => !draftProblem(event, item)),
  }
}
