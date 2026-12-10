import type { Interval } from './model.ts'

export const conferenceTimeZone = 'UTC'

const quarter = 15 * 60_000
const day = 24 * 60 * 60_000
const offsetFormatters = new Map<string, Intl.DateTimeFormat>()
const timeFormatters = new Map<string, Intl.DateTimeFormat>()
const dateFormatters = new Map<string, Intl.DateTimeFormat>()
const utcDateRangeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: conferenceTimeZone, day: 'numeric', month: 'short', year: 'numeric',
})

function localParts(instant: Date, zone: string): Record<string, string> {
  let formatter = offsetFormatters.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    })
    offsetFormatters.set(zone, formatter)
  }
  return Object.fromEntries(formatter.formatToParts(instant).map(part => [part.type, part.value]))
}

export function wallTime(instant: string, zone: string): string {
  const p = localParts(new Date(instant), zone)
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`
}

export function parseUtcDateTime(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null
  const timestamp = Date.parse(`${value}:00Z`)
  if (!Number.isFinite(timestamp)) return null
  const instant = new Date(timestamp).toISOString()
  return instant.slice(0, 16) === value ? instant : null
}

export function parseUtcDateRange(firstDate: string, lastDate: string): Interval | null {
  const start = parseUtcDateTime(`${firstDate}T00:00`)
  const last = parseUtcDateTime(`${lastDate}T00:00`)
  if (!start || !last || start > last) return null
  const end = new Date(Date.parse(last) + day).toISOString()
  return end.startsWith('+') ? null : { start, end }
}

export function isUtcDateRange(interval: Interval): boolean {
  const start = Date.parse(interval.start)
  const end = Date.parse(interval.end)
  return start < end && start % day === 0 && end % day === 0 && validInstant(interval.start) && validInstant(interval.end)
}

export function formatUtcDateRange(interval: Interval): string {
  return utcDateRangeFormatter.formatRange(new Date(interval.start), new Date(Date.parse(interval.end) - day))
}

/** An empty list identifies a clock gap. Two entries identify a repeated wall time. */
export function resolveWallTime(local: string, zone: string): string[] {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return []
  const nominal = Date.parse(local + ':00Z')
  if (!Number.isFinite(nominal)) return []
  // Probe both sides of the local date to collect offsets across any transition.
  const offsets = new Set<number>()
  for (const hours of [-48, -24, 0, 24, 48]) {
    const probe = new Date(nominal + hours * 3_600_000)
    offsets.add(Date.parse(wallTime(probe.toISOString(), zone) + ':00Z') - probe.getTime())
  }
  return [...offsets].map(offset => new Date(nominal - offset).toISOString())
    .filter(instant => wallTime(instant, zone) === local).sort()
}

export function formatTime(instant: string, zone: string): string {
  let formatter = timeFormatters.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    })
    timeFormatters.set(zone, formatter)
  }
  return formatter.format(new Date(instant))
}

export function formatDate(instant: string, zone: string): string {
  let formatter = dateFormatters.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone, weekday: 'short', month: 'short', day: 'numeric',
    })
    dateFormatters.set(zone, formatter)
  }
  return formatter.format(new Date(instant))
}

function validInstant(value: string): boolean {
  return /^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(value) &&
    Number.isFinite(Date.parse(value)) && Date.parse(value) % quarter === 0
}

export function checkInterval(value: Interval): void {
  if (!validInstant(value.start) || !validInstant(value.end))
    throw new Error('Use exact instants on 15-minute boundaries.')
  if (Date.parse(value.start) >= Date.parse(value.end))
    throw new Error('End time must follow start time.')
}

export function overlaps(a: Interval, b: Interval): boolean {
  return Date.parse(a.start) < Date.parse(b.end) && Date.parse(b.start) < Date.parse(a.end)
}

export function contains(outer: Interval, inner: Interval): boolean {
  return Date.parse(outer.start) <= Date.parse(inner.start) && Date.parse(outer.end) >= Date.parse(inner.end)
}

export function mergeIntervals(ranges: Interval[]): Interval[] {
  const result: Interval[] = []
  for (const item of [...ranges].sort((a,b) => Date.parse(a.start) - Date.parse(b.start))) {
    const last = result.at(-1)
    if (last && Date.parse(last.end) >= Date.parse(item.start)) {
      if (Date.parse(item.end) > Date.parse(last.end)) last.end = item.end
    } else {
      result.push({ ...item })
    }
  }
  return result
}
