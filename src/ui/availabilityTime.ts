import { availabilityForInterval, availabilityParticipants } from '../core/actions.ts'
import type { Availability, ForumEvent, Interval, PollWindow } from '../core/model.ts'
import { formatDate, formatTime, wallTime } from '../core/time.ts'

const quarterHour = 15 * 60 * 1_000
const dayLength = 24 * 60 * 60 * 1_000
const offsetFormatters = new Map<string, Intl.DateTimeFormat>()

export interface AvailabilityQuarter extends Interval {
  row: number
}

export interface ConferenceQuarter extends AvailabilityQuarter {
  windowIds: string[]
  counts: ReturnType<typeof availabilityForInterval>
}

interface AvailabilityDay<Quarter extends AvailabilityQuarter> {
  date: string
  slots: Quarter[]
}

export interface AvailabilityWeek<Quarter extends AvailabilityQuarter = AvailabilityQuarter> {
  days: AvailabilityDay<Quarter>[]
  zone: string
  rowCount: number
  axis: { row: number; label: string; repeated: boolean }[]
}

export function intervalBoundaries(interval: Interval) {
  const end = Date.parse(interval.end)
  const boundaries: string[] = []
  for (let instant = Date.parse(interval.start); instant < end; instant += quarterHour) {
    boundaries.push(new Date(instant).toISOString())
  }
  boundaries.push(new Date(end).toISOString())
  return boundaries
}

export function localDay(instant: string, zone: string) {
  return wallTime(instant, zone).slice(0, 10)
}

const dateKey = (timestamp: number) => new Date(timestamp).toISOString().slice(0, 10)
const dateStart = (day: string) => Date.parse(`${day}T00:00:00Z`)

function mondayOf(day: string) {
  const date = new Date(dateStart(day))
  return date.getTime() - (date.getUTCDay() + 6) % 7 * dayLength
}

export function weekStartForDate(day: string, offset = 0) {
  return dateKey(mondayOf(day) + offset * 7 * dayLength)
}

export function availabilityWeekStarts(windows: PollWindow[], zone: string) {
  const weeks = new Set<string>()
  for (const window of windows) {
    const first = Date.parse(window.start)
    const last = Date.parse(window.end) - quarterHour
    if (last < first) continue
    const from = mondayOf(localDay(window.start, zone))
    const through = mondayOf(localDay(new Date(last).toISOString(), zone))
    for (let week = from; week <= through; week += 7 * dayLength) weeks.add(dateKey(week))
  }
  return [...weeks].sort()
}

export function personalAvailabilityWeek(week: string, zone: string): AvailabilityWeek {
  const startOfWeek = dateStart(week)
  const days: AvailabilityDay<AvailabilityQuarter>[] = Array.from({ length: 7 }, (_, day) => ({
    date: dateKey(startOfWeek + day * dayLength), slots: [],
  }))
  const daysByDate = new Map(days.map(day => [day.date, day]))
  const repeated = new Set<number>()
  const secondOccurrence = new Set<AvailabilityQuarter>()

  // Scan one extra UTC day on each side so all seven display dates are covered in every viewer timezone.
  for (let instant = startOfWeek - dayLength; instant < startOfWeek + 8 * dayLength; instant += quarterHour) {
    const start = new Date(instant).toISOString()
    const local = wallTime(start, zone)
    const date = local.slice(0, 10)
    const day = daysByDate.get(date)
    if (!day) continue
    const row = Number(local.slice(11, 13)) * 4 + Math.floor(Number(local.slice(14, 16)) / 15)
    const end = new Date(instant + quarterHour).toISOString()
    const quarter = { start, end, row }
    if (day.slots.some(slot => slot.row === row)) {
      repeated.add(row)
      secondOccurrence.add(quarter)
    }
    day.slots.push(quarter)
  }

  const slots = days.flatMap(day => day.slots)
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
    const minute = String(row % 4 * 15).padStart(2, '0')
    return [{ row: index, label: `${hour}:${minute}`, repeated }]
  })
  return { days, zone, rowCount: clockRows.length, axis: labels }
}

export function availabilityWeek(event: ForumEvent, week: string, zone: string, availability: Availability[]): AvailabilityWeek<ConferenceQuarter> {
  const calendar = personalAvailabilityWeek(week, zone)
  const participantIds = availabilityParticipants(event)
  const windows = event.windows.map(window => ({ id: window.id, start: Date.parse(window.start), end: Date.parse(window.end) }))
  const days = calendar.days.map(({ date, slots }) => ({
    date,
    slots: slots.flatMap(quarter => {
      const start = Date.parse(quarter.start)
      const end = start + quarterHour
      const windowIds = windows.filter(window => start >= window.start && end <= window.end).map(window => window.id)
      if (!windowIds.length) return []
      return [{ ...quarter, windowIds, counts: availabilityForInterval(availability, quarter, participantIds) }]
    }),
  }))
  const slots = days.flatMap(day => day.slots)
  if (!slots.length) return { days, zone, rowCount: 0, axis: [] }
  const firstRow = slots.reduce((first, slot) => Math.min(first, slot.row), calendar.rowCount - 1)
  const lastRow = slots.reduce((last, slot) => Math.max(last, slot.row), 0)
  const firstVisible = calendar.axis.findLast(label => label.row <= firstRow)!.row
  const endVisible = calendar.axis.find(label => label.row > lastRow)?.row ?? calendar.rowCount
  for (const slot of slots) slot.row -= firstVisible

  return {
    days,
    zone,
    rowCount: endVisible - firstVisible,
    axis: calendar.axis.filter(({ row }) => row >= firstVisible && row < endVisible).map(label => ({ ...label, row: label.row - firstVisible })),
  }
}

export function intervalLabel(interval: Interval, zone: string) {
  const startOffset = offsetLabel(interval.start, zone)
  const endOffset = offsetLabel(interval.end, zone)
  const changed = startOffset !== endOffset
  const start = `${formatDate(interval.start, zone)}, ${formatTime(interval.start, zone)}${changed ? ` ${startOffset}` : ''}`
  const endTime = `${formatTime(interval.end, zone)}${changed ? ` ${endOffset}` : ''}`
  const sameDay = localDay(interval.start, zone) === localDay(interval.end, zone)
  return `${start} – ${sameDay ? endTime : `${formatDate(interval.end, zone)}, ${endTime}`}`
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

export function boundaryLabels(boundaries: string[], zone: string) {
  const localTimes = boundaries.map((instant) => wallTime(instant, zone))
  const repeats = new Set<string>()
  const seen = new Set<string>()
  for (const local of localTimes) {
    if (seen.has(local)) repeats.add(local)
    seen.add(local)
  }
  const date = localTimes[0]?.slice(0, 10)
  return boundaries.map((instant, index) => {
    const local = localTimes[index]
    const dateLabel = local.slice(0, 10) === date ? '' : `${formatDate(instant, zone)}, `
    return `${dateLabel}${formatTime(instant, zone)}${repeats.has(local) ? ` ${offsetLabel(instant, zone)}` : ''}`
  })
}
