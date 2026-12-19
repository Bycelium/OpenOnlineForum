import type { ForumData } from '../open_forum/data.ts'
import { checkInterval } from '../time.ts'
import type { Interval } from '../time.ts'
import type { Availability, AvailabilityChange, AvailabilityCommand, AvailabilityStatus } from './model.ts'

interface Span {
  start: number
  end: number
}

interface Calendar {
  ranges: Span[]
  tentative: Span[]
  answered: Span[]
}

interface AvailabilitySpan extends Span {
  before: AvailabilityStatus
  after: AvailabilityStatus
}

export interface AvailabilityCounts {
  full: number
  partial: number
  maybe: number
  unavailable: number
  unknown: number
}

const statuses = new Set<AvailabilityStatus>(['available', 'maybe', 'unavailable', 'unknown'])

function span({ start, end }: Interval): Span {
  return { start: Date.parse(start), end: Date.parse(end) }
}

function mergeSpans(spans: Span[]) {
  const merged: Span[] = []
  for (const next of spans.toSorted((a, b) => a.start - b.start)) {
    const previous = merged.at(-1)
    if (previous && previous.end >= next.start) previous.end = Math.max(previous.end, next.end)
    else merged.push({ ...next })
  }
  return merged
}

function covering(spans: Span[], instant: number) {
  let low = 0
  let high = spans.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (spans[middle].end <= instant) low = middle + 1
    else high = middle
  }
  return spans[low]
}

function includes(spans: Span[], target: Span) {
  const range = covering(spans, target.start)
  return range && range.start <= target.start && range.end >= target.end
}

function intersects(spans: Span[], target: Span) {
  const range = covering(spans, target.start)
  return range && range.start < target.end
}

export function indexCalendar(calendar?: Availability): Calendar {
  return {
    ranges: mergeSpans(calendar?.ranges.map(span) ?? []),
    tentative: mergeSpans(calendar?.tentative?.map(span) ?? []),
    answered: mergeSpans(calendar?.answered.map(span) ?? []),
  }
}

export function indexAvailability(availability: Availability[], personIds: string[]) {
  const byPerson = new Map(availability.map(calendar => [calendar.personId, calendar]))
  const calendars: Calendar[] = []
  const ids = new Set(personIds)
  for (const id of ids) {
    const calendar = byPerson.get(id)
    if (calendar) calendars.push(indexCalendar(calendar))
  }
  return { calendars, unrecorded: ids.size - calendars.length }
}

export function availabilityCountsFor(index: ReturnType<typeof indexAvailability>, interval: Interval): AvailabilityCounts {
  const target = span(interval)
  const counts = { full: 0, partial: 0, maybe: 0, unavailable: 0, unknown: index.unrecorded }
  for (const calendar of index.calendars) {
    if (includes(calendar.ranges, target)) counts.full++
    else if (intersects(calendar.ranges, target)) counts.partial++
    else if (intersects(calendar.tentative, target)) counts.maybe++
    else if (includes(calendar.answered, target)) counts.unavailable++
    else counts.unknown++
  }
  return counts
}

export function availabilityForInterval(availability: Availability[], interval: Interval, personIds: string[]) {
  return availabilityCountsFor(indexAvailability(availability, personIds), interval)
}

export function slotAvailability(availability: Availability[], personId: string, interval: Interval): AvailabilityStatus {
  const { ranges, tentative, answered } = indexCalendar(availability.find(calendar => calendar.personId === personId))
  const target = span(interval)
  const hasUncoveredTime = (spans: Span[], covered: Span[]) => spans.some(range => {
    const overlap = { start: Math.max(range.start, target.start), end: Math.min(range.end, target.end) }
    return overlap.start < overlap.end && !includes(covered, overlap)
  })
  if (hasUncoveredTime(answered, mergeSpans([...ranges, ...tentative]))) return 'unavailable'
  if (hasUncoveredTime(tentative, ranges)) return 'maybe'
  return includes(ranges, target) ? 'available' : 'unknown'
}

function calendarStatus(calendar: Calendar, target: Span): AvailabilityStatus {
  if (includes(calendar.ranges, target)) return 'available'
  if (includes(calendar.tentative, target)) return 'maybe'
  if (includes(calendar.answered, target)) return 'unavailable'
  return 'unknown'
}

export function availabilityStatusAt(calendar: Calendar, interval: Interval) {
  return calendarStatus(calendar, span(interval))
}

function asInterval({ start, end }: Span) {
  return { start: new Date(start).toISOString(), end: new Date(end).toISOString() }
}

function validEdit(command: AvailabilityCommand) {
  if (command.type === 'edit-availability') {
    if (!statuses.has(command.status) || !command.ranges.length) throw new Error('Choose at least one time to edit.')
    command.ranges.forEach(checkInterval)
    return
  }
  const checked = command.changes.map(change => {
    checkInterval(change)
    if (!statuses.has(change.before) || !statuses.has(change.after)) throw new Error('Choose a valid availability answer.')
    return span(change)
  }).sort((a, b) => a.start - b.start)
  if (checked.some((range, i) => i > 0 && range.start < checked[i - 1].end)) {
    throw new Error('Availability changes cannot overlap.')
  }
}

export function applyAvailabilityCommand(data: ForumData, personId: string | null, command: AvailabilityCommand) {
  if (!personId || !data.profiles.some(profile => profile.id === personId)) throw new Error('Sign in to edit your availability.')
  validEdit(command)

  const previous = data.availability.find(calendar => calendar.personId === personId)
  const calendar = indexCalendar(previous)
  const edits: (Span | AvailabilitySpan)[] = command.type === 'edit-availability'
    ? mergeSpans(command.ranges.map(span))
    : command.changes.map(change => ({ ...span(change), before: change.before, after: change.after })).sort((a, b) => a.start - b.start)
  const endpoints = [...new Set([...calendar.ranges, ...calendar.answered, ...calendar.tentative, ...edits]
    .flatMap(range => [range.start, range.end]))].sort((a, b) => a - b)
  const available: Span[] = []
  const tentative: Span[] = []
  const answered: Span[] = []
  const changes: (Span & Pick<AvailabilityChange, 'before' | 'after'>)[] = []
  let editIndex = 0

  for (let i = 1; i < endpoints.length; i++) {
    const range = { start: endpoints[i - 1], end: endpoints[i] }
    const before = calendarStatus(calendar, range)
    let after = before
    while (edits[editIndex] && edits[editIndex].end <= range.start) editIndex++
    const edit = edits[editIndex]
    if (edit && edit.start <= range.start) {
      if (command.type === 'edit-availability' && (!command.preserveAvailable || before !== 'available')) after = command.status
      else if ('before' in edit && edit.after === before) after = edit.before
    }
    if (after === 'available') available.push(range)
    if (after === 'maybe') tentative.push(range)
    if (after !== 'unknown') answered.push(range)
    if (before !== after) {
      const last = changes.at(-1)
      if (last?.end === range.start && last.before === before && last.after === after) last.end = range.end
      else changes.push({ ...range, before, after })
    }
  }

  if (!changes.length) return { data, undo: [] }
  const next: Availability = {
    personId, ranges: mergeSpans(available).map(asInterval), answered: mergeSpans(answered).map(asInterval),
  }
  if (tentative.length) next.tentative = mergeSpans(tentative).map(asInterval)
  const availability = next.answered.length
    ? previous ? data.availability.map(item => item === previous ? next : item) : [...data.availability, next]
    : data.availability.filter(item => item !== previous)
  return {
    data: { ...data, availability },
    undo: changes.map(({ before, after, ...range }) => ({ ...asInterval(range), before, after })),
  }
}
