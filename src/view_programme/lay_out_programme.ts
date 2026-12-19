import type { Booking, ForumEvent, GlobalBlock, Slot } from './model.ts'
import type { Session } from '../open_forum/model.ts'
import { isBookingOpen } from '../plan_edition/edition_stage.ts'
import { conferenceTimeZone, wallTime } from '../time.ts'

export type ScheduleItem = (GlobalBlock & { type: 'block' }) | (Slot & {
  type: 'slot'; sessions: Session[]; open: number
})

interface DayEntry {
  item: ScheduleItem
  start: number
  end: number
  continued: boolean
}

export interface ProgrammeDay {
  date: string
  rooms: string[]
  boundaries: number[]
  entries: (DayEntry & { from: number; to: number })[]
}

const dayLength = 24 * 60 * 60 * 1_000
const quarterHour = 15 * 60 * 1_000
const iso = (timestamp: number) => new Date(timestamp).toISOString()

export function scheduledItems(event: ForumEvent, now = Date.now()): ScheduleItem[] {
  const sessions = new Map(event.sessions.map(session => [session.id, session]))
  const bookings = new Map<string, string[]>()
  for (const { slotId, sessionId } of event.bookings) {
    const reserved = bookings.get(slotId)
    if (reserved) reserved.push(sessionId)
    else bookings.set(slotId, [sessionId])
  }
  const bookable = isBookingOpen(event, now)
  return [
    ...event.published.blocks.map(block => ({ ...block, type: 'block' as const })),
    ...event.published.slots.flatMap(slot => {
      const reserved = bookings.get(slot.id) ?? []
      const booked = reserved.flatMap(id => sessions.get(id) ?? [])
      const open = bookable && Date.parse(slot.end) > now ? Math.max(0, slot.capacity - reserved.length) : 0
      return booked.length || open ? [{ ...slot, type: 'slot' as const, sessions: booked, open }] : []
    }),
  ]
}

export function agendaSchedule(items: ScheduleItem[], bookings: Booking[], actorId: string): ScheduleItem[] {
  const missedBySlot = new Map<string, Set<string>>()
  for (const { slotId, sessionId, missed } of bookings) {
    if (!missed) continue
    const sessions = missedBySlot.get(slotId)
    if (sessions) sessions.add(sessionId)
    else missedBySlot.set(slotId, new Set([sessionId]))
  }
  return items.flatMap((item): ScheduleItem[] => {
    if (item.type === 'block') return [item]
    const missed = missedBySlot.get(item.id)
    const sessions = item.sessions.filter(session => !missed?.has(session.id) &&
      (session.ownerId === actorId || session.interested.includes(actorId)))
    return sessions.length ? [{ ...item, sessions, open: 0 }] : []
  })
}

function dateBoundary(earlier: number, later: number, date: string, dateAt: (instant: number) => string) {
  while (later - earlier > 1) {
    const middle = Math.floor((earlier + later) / 2)
    if (dateAt(middle) === date) earlier = middle
    else later = middle
  }
  return later
}

function* daySegments(start: number, end: number, zone: string, dateAt: (instant: number) => string) {
  if (end <= start) return
  if (zone === conferenceTimeZone) {
    for (let from = start; from < end;) {
      const to = Math.min(end, (Math.floor(from / dayLength) + 1) * dayLength)
      yield { date: iso(from).slice(0, 10), start: from, end: to }
      from = to
    }
    return
  }

  // Read local dates in instant order, including zones that roll back into the previous date.
  let from = start
  let date = dateAt(start)
  let previous = start
  const last = end - 1
  const firstQuarter = (Math.floor(start / quarterHour) + 1) * quarterHour
  for (let probe = Math.min(firstQuarter, last); previous < last; probe = Math.min(probe + quarterHour, last)) {
    const next = dateAt(probe)
    if (next !== date) {
      const boundary = dateBoundary(previous, probe, date, dateAt)
      yield { date, start: from, end: boundary }
      from = boundary
      date = next
    }
    previous = probe
  }
  yield { date, start: from, end }
}

export function programmeDays(items: ScheduleItem[], roomIds: string[], zone: string): ProgrammeDay[] {
  const days = new Map<string, DayEntry[]>()
  const dates = new Map<number, string>()
  function dateAt(instant: number) {
    const cached = dates.get(instant)
    if (cached) return cached
    const date = wallTime(iso(instant), zone).slice(0, 10)
    dates.set(instant, date)
    return date
  }

  for (const item of items) {
    const start = Date.parse(item.start)
    const end = Date.parse(item.end)
    for (const { date, start: from, end: to } of daySegments(start, end, zone, dateAt)) {
      const entry = { item, start: from, end: to, continued: from !== start }
      const entries = days.get(date)
      if (entries) entries.push(entry)
      else days.set(date, [entry])
    }
  }

  return [...days].sort(([a], [b]) => a.localeCompare(b)).map(([date, entries]) => {
    const usedRooms = new Set(entries.flatMap(({ item }) => item.type === 'slot' ? [item.roomId] : []))
    const rooms = [...roomIds.filter(id => usedRooms.delete(id)), ...usedRooms]
    const boundaries = [...new Set(entries.flatMap(({ start, end }) => [start, end]))].sort((a, b) => a - b)
    const boundaryIndex = new Map(boundaries.map((instant, index) => [instant, index]))
    const column = (item: ScheduleItem) => item.type === 'slot' ? rooms.indexOf(item.roomId) : -1
    return {
      date, rooms, boundaries,
      entries: entries.sort((a, b) => a.start - b.start || column(a.item) - column(b.item) || a.end - b.end)
        .map(entry => ({ ...entry, from: boundaryIndex.get(entry.start)!, to: boundaryIndex.get(entry.end)! })),
    }
  })
}
