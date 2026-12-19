import { availabilityCountsFor, availabilityStatusAt } from './calendar.ts'
import type { AvailabilityCounts, indexAvailability, indexCalendar } from './calendar.ts'
import type { Availability, AvailabilityStatus } from './model.ts'
import type { Interval } from '../time.ts'
import { formatDate, formatTime, resolveWallTime, wallTime } from '../time.ts'

export { availabilityCountsFor, indexAvailability } from './calendar.ts'

const quarterHour = 15 * 60 * 1_000
const hour = 4 * quarterHour
const dayLength = 24 * 60 * 60 * 1_000
const offsetFormatters = new Map<string, Intl.DateTimeFormat>()
export const calendarDate = (day: string) => new Date(`${day}T00:00:00Z`)
const dateKey = (value: Date | number) => new Date(value).toISOString().slice(0, 10)
const dateStart = (day: string) => calendarDate(day).getTime()
const addDays = (day: string, days: number) => dateKey(dateStart(day) + days * dayLength)
export const monthStart = (day: string) => `${day.slice(0, 7)}-01`

export interface AvailabilityQuarter extends Interval {
  row: number
}

export interface AvailabilityDay {
  date: string
  slots: AvailabilityQuarter[]
}

export interface AvailabilityWeek {
  days: AvailabilityDay[]
  zone: string
  rowCount: number
  axis: { row: number; label: string; repeated: boolean }[]
}

export function localDay(instant: string, zone: string) {
  return wallTime(instant, zone).slice(0, 10)
}

export function adjacentMonth(day: string, offset: number) {
  const date = calendarDate(monthStart(day))
  date.setUTCMonth(date.getUTCMonth() + offset)
  return dateKey(date)
}

export function availabilityMonth(today: string, page: string | null, zone: string) {
  const first = page ?? today
  const monthDays = page ? (dateStart(adjacentMonth(page, 1)) - dateStart(first)) / dayLength : 28
  const count = Math.ceil(monthDays / 7) * 7
  return calendarDays(first, count, zone)
}

function calendarDays(first: string, count: number, zone: string) {
  const startOfWeek = dateStart(first)
  const days: AvailabilityDay[] = Array.from({ length: count }, (_, day) => ({
    date: dateKey(startOfWeek + day * dayLength), slots: [],
  }))
  const daysByDate = new Map(days.map(day => [day.date, day]))
  for (let instant = startOfWeek - dayLength; instant < startOfWeek + (count + 1) * dayLength; instant += quarterHour) {
    const start = new Date(instant).toISOString()
    const local = wallTime(start, zone)
    const day = daysByDate.get(local.slice(0, 10))
    if (!day) continue
    const row = Number(local.slice(11, 13)) * 4 + Math.floor(Number(local.slice(14, 16)) / 15)
    day.slots.push({ start, end: new Date(instant + quarterHour).toISOString(), row })
  }
  return days
}

export function personalAvailabilityWeek(first: string, zone: string, count = 7): AvailabilityWeek {
  const days = calendarDays(first, count, zone)
  const repeated = new Set<number>()
  const secondOccurrence = new Set<AvailabilityQuarter>()

  for (const day of days) {
    const rows = new Set<number>()
    for (const quarter of day.slots) {
      if (rows.has(quarter.row)) {
        repeated.add(quarter.row)
        secondOccurrence.add(quarter)
      }
      rows.add(quarter.row)
    }
  }

  const slots = days.flatMap(day => day.slots)
  const minuteOffset = slots.length ? Number(wallTime(slots[0].start, zone).slice(14, 16)) % 15 : 0
  const repeatedRows = [...repeated].sort((a, b) => a - b)
  const clockRows = Array.from({ length: 96 }, (_, row) => ({ row, repeated: false }))
  if (repeatedRows.length) {
    clockRows.splice(repeatedRows.at(-1)! + 1, 0, ...repeatedRows.map(row => ({ row, repeated: true })))
  }
  const rowIndexes = new Map(clockRows.map(({ row, repeated }, index) => [`${row}:${repeated}`, index]))
  for (const slot of slots) slot.row = rowIndexes.get(`${slot.row}:${secondOccurrence.has(slot)}`)!

  const labels = clockRows.flatMap(({ row, repeated }, index) => {
    if (row % 4 !== 0 && !(repeated && row === repeatedRows[0])) return []
    const hour = String(Math.floor(row / 4)).padStart(2, '0')
    const minute = String(row % 4 * 15 + minuteOffset).padStart(2, '0')
    return [{ row: index, label: `${hour}:${minute}`, repeated }]
  })
  return { days, zone, rowCount: clockRows.length, axis: labels }
}

export function intervalLabel(interval: Interval, zone: string, style: 'short' | 'full' = 'short') {
  const startOffset = offsetLabel(interval.start, zone)
  const endOffset = offsetLabel(interval.end, zone)
  const fullDate = style === 'full' ? new Intl.DateTimeFormat('en-GB', {
    timeZone: zone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  }) : undefined
  const dateLabel = (instant: string) => fullDate?.format(new Date(instant)) ?? formatDate(instant, zone)
  const showOffsets = startOffset !== endOffset || (style === 'full' && [interval.start, interval.end].some(instant =>
    resolveWallTime(wallTime(instant, zone), zone).length > 1))
  const start = `${dateLabel(interval.start)}, ${formatTime(interval.start, zone)}${showOffsets ? ` ${startOffset}` : ''}`
  const endTime = `${formatTime(interval.end, zone)}${showOffsets ? ` ${endOffset}` : ''}`
  const sameDay = localDay(interval.start, zone) === localDay(interval.end, zone)
  return `${start} – ${sameDay ? endTime : `${dateLabel(interval.end)}, ${endTime}`}`
}

export function offsetLabel(instant: string, zone: string) {
  let formatter = offsetFormatters.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en', {
      timeZone: zone, timeZoneName: 'shortOffset', hour: 'numeric', minute: 'numeric',
    })
    offsetFormatters.set(zone, formatter)
  }
  return formatter.formatToParts(Date.parse(instant)).find((part) => part.type === 'timeZoneName')?.value ?? ''
}

export interface BestAvailability extends Interval {
  counts: AvailabilityCounts
}

export function availabilityCountLabel({ full, partial, maybe, unavailable, unknown }: AvailabilityCounts) {
  return `${full} confirmed, ${partial} partly available, ${maybe} maybe, ${unavailable} unavailable, ${unknown} unknown`
}

export function availabilityHeatmapLevel({ full, partial, maybe, unavailable, unknown }: AvailabilityCounts) {
  const answered = full + partial + maybe + unavailable
  return { answered: answered > 0, intensity: heatmapIntensity(full, answered + unknown) }
}

export function heatmapIntensity(full: number, total: number) {
  return full > 0 ? Math.ceil(full / total * 4) : 0
}

function activeHours(index: ReturnType<typeof indexAvailability>, first: number, end: number, duration: number, group: 'ranges' | 'answered') {
  const events = new Int32Array((end - first) / quarterHour + 1)
  for (const calendar of index.calendars) {
    for (const range of calendar[group]) {
      const from = Math.max(first, range.start)
      const until = Math.min(end - quarterHour, range.end - duration)
      if (until < from) continue
      events[(from - first) / quarterHour]++
      events[(until - first) / quarterHour + 1]--
    }
  }
  let participants = 0
  for (let i = 0; i < events.length; i++) {
    participants += events[i]
    events[i] = participants
  }
  return events
}

function prefer(candidate: AvailabilityCounts, current?: AvailabilityCounts) {
  if (!current) return true
  return (candidate.full - current.full || candidate.partial - current.partial ||
    candidate.maybe - current.maybe || candidate.unavailable - current.unavailable) > 0
}

function availabilitySummaryIndex(slots: AvailabilityQuarter[], index: ReturnType<typeof indexAvailability>) {
  const first = Date.parse(slots[0]?.start ?? '')
  const end = Date.parse(slots.at(-1)?.end ?? '')
  const confirmed = slots.length ? activeHours(index, first, end, hour, 'ranges') : []
  const answered = slots.length ? activeHours(index, first, end, quarterHour, 'answered') : []
  const position = (instant: string) => (Date.parse(instant) - first) / quarterHour

  return (quarters: AvailabilityQuarter[]) => {
    const candidates = quarters.slice(0, -3)
    const full = candidates.reduce((most, slot) => Math.max(most, confirmed[position(slot.start)]), 0)
    const hasAnswer = quarters.some(slot => answered[position(slot.start)] > 0)
    let best: BestAvailability | undefined
    if (hasAnswer) {
      for (const slot of candidates) {
        const i = position(slot.start)
        if (confirmed[i] !== full || (!full && (answered[i] + answered[i + 1] + answered[i + 2] + answered[i + 3] === 0))) continue
        const range = { start: slot.start, end: new Date(Date.parse(slot.start) + hour).toISOString() }
        const counts = availabilityCountsFor(index, range)
        if (prefer(counts, best?.counts)) best = { ...range, counts }
        if (full) break
      }
    }
    return { full, answered: hasAnswer, best }
  }
}

export function summarizeAvailability(days: AvailabilityDay[], index: ReturnType<typeof indexAvailability>) {
  const summarize = availabilitySummaryIndex(days.flatMap(day => day.slots), index)
  return days.map(day => ({ ...day, ...summarize(day.slots) }))
}

export function bestWeekAvailability(days: AvailabilityDay[], index: ReturnType<typeof indexAvailability>) {
  const slots = days.flatMap(day => day.slots)
  return availabilitySummaryIndex(slots, index)(slots).best
}

export function personalDayStatus(day: AvailabilityDay, calendar: ReturnType<typeof indexCalendar>): AvailabilityStatus | 'partial' {
  const states = new Set(day.slots.map(quarter => availabilityStatusAt(calendar, quarter)))
  if (states.has('available')) return states.size === 1 ? 'available' : 'partial'
  if (states.has('maybe')) return 'maybe'
  if (states.has('unavailable')) return 'unavailable'
  return 'unknown'
}

export function hasAvailabilityAnswerSoon(availability: Availability[], actorId: string, zone: string, now = new Date()) {
  const calendar = availability.find(item => item.personId === actorId)
  if (!calendar) return false
  const start = localDay(now.toISOString(), zone)
  const boundary = resolveWallTime(`${addDays(start, 28)}T00:00`, zone)[0]
  const end = boundary ? Date.parse(boundary) : now.getTime() + 28 * dayLength
  return calendar.answered.some(range => Date.parse(range.end) > now.getTime() && Date.parse(range.start) < end)
}
