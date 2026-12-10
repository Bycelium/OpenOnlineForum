import type { Interval } from '../core/model.ts'
import { formatDate, formatTime, wallTime } from '../core/time.ts'

const quarterHour = 15 * 60 * 1_000
const offsetFormatters = new Map<string, Intl.DateTimeFormat>()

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

export function intervalsByLocalDay(interval: Interval, zone: string) {
  const days = new Map<string, Interval[]>()
  const boundaries = intervalBoundaries(interval)
  for (let index = 0; index + 1 < boundaries.length; index += 1) {
    const start = boundaries[index]
    const day = localDay(start, zone)
    const slot = { start, end: boundaries[index + 1] }
    const slots = days.get(day)
    if (slots) slots.push(slot)
    else days.set(day, [slot])
  }
  return days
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
