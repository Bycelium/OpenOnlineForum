import { indexCalendar } from '../share_availability/calendar.ts'
import type { Availability } from '../share_availability/model.ts'
import { formats } from '../open_forum/model.ts'
import type { Format, Forum } from '../open_forum/model.ts'
import { waitingProposals } from '../open_forum/project_sessions.ts'
import { mergeIntervals, quarterHour } from '../time.ts'
import type { Interval } from '../time.ts'
import type { ForumEvent } from '../view_programme/model.ts'
import { defaultSlotDurations } from './preview_programme.ts'

type Counts = Record<Format, number>
type Span = { start: number; end: number }
type Owner = { proposals: Counts; free: Span[] }

function emptyCounts(): Counts {
  return { talk: 0, panel: 0, workshop: 0, poster: 0 }
}

function ownerBookings(forum: Forum, editions: ForumEvent[], owners: Map<string, Counts>, now: number) {
  const proposals = new Map(forum.sessions.map(session => [session.id, session]))
  const byPerson = new Map<string, Interval[]>()
  for (const edition of editions) {
    const slots = new Map(edition.published.slots.map(slot => [slot.id, slot]))
    for (const booking of edition.bookings) {
      const slot = slots.get(booking.slotId)
      const proposal = proposals.get(booking.sessionId)
      if (booking.missed || !slot || !proposal || Date.parse(slot.end) <= now) continue
      const person = proposal.ownerId
      if (!owners.has(person)) continue
      const intervals = byPerson.get(person) ?? []
      intervals.push(slot)
      byPerson.set(person, intervals)
    }
  }
  return byPerson
}

function withoutBookings(confirmed: Span[], booked: Interval[]) {
  const busy = mergeIntervals(booked).map(({ start, end }) => ({ start: Date.parse(start), end: Date.parse(end) }))
  const free: Span[] = []
  let booking = 0
  for (const { start, end } of confirmed) {
    let nextStart = start
    while (busy[booking] && busy[booking].end <= start) booking++
    while (busy[booking] && busy[booking].start < end) {
      const { start: bookingStart, end: bookingEnd } = busy[booking]
      if (bookingStart > nextStart) free.push({ start: nextStart, end: bookingStart })
      nextStart = bookingEnd
      if (nextStart >= end) break
      booking++
    }
    if (nextStart < end) free.push({ start: nextStart, end })
  }
  return free
}

function indexDefaultStarts(owners: Owner[], format: Format) {
  const duration = defaultSlotDurations[format]
  const changes = new Map<number, number>()
  for (const { proposals, free } of owners) {
    const count = proposals[format]
    if (!count) continue
    for (const { start, end } of free) {
      const lastStart = end - duration
      if (lastStart < start) continue
      changes.set(start, (changes.get(start) ?? 0) + count)
      // A slot can start at lastStart and end exactly at the availability boundary.
      const afterLastStart = lastStart + 1
      changes.set(afterLastStart, (changes.get(afterLastStart) ?? 0) - count)
    }
  }
  let count = 0
  const countsByStart = [...changes].sort(([a], [b]) => a - b).map(([start, change]) => {
    count += change
    return { start, count }
  })
  return (start: number) => {
    let low = 0
    let high = countsByStart.length
    while (low < high) {
      const middle = (low + high) >>> 1
      if (countsByStart[middle].start <= start) low = middle + 1
      else high = middle
    }
    return countsByStart[low - 1]?.count ?? 0
  }
}

export function indexPlannerAvailability(forum: Forum, events: ForumEvent[], availability: Availability[], now = Date.now()) {
  const editions = events.filter(event => forum.editionIds.includes(event.id))
  const waiting = emptyCounts()
  const proposalsByOwner = new Map<string, Counts>()
  for (const { ownerId, format } of waitingProposals(forum, editions, now)) {
    waiting[format]++
    const proposals = proposalsByOwner.get(ownerId) ?? emptyCounts()
    proposals[format]++
    proposalsByOwner.set(ownerId, proposals)
  }
  const calendars = new Map(availability.map(calendar => [calendar.personId, calendar]))
  const bookings = ownerBookings(forum, editions, proposalsByOwner, now)
  const owners = [...proposalsByOwner].flatMap(([person, proposals]) => {
    const confirmed = indexCalendar(calendars.get(person)).ranges
    const free = withoutBookings(confirmed, bookings.get(person) ?? [])
    return free.length ? [{ proposals, free }] : []
  })
  const byFormat = formats.map(format => ({ format, countAt: indexDefaultStarts(owners, format) }))

  return {
    waiting,
    forPeriod(start: number, end: number) {
      const counts = emptyCounts()
      for (const { proposals, free } of owners) {
        for (const format of formats) {
          const duration = defaultSlotDurations[format]
          if (proposals[format] && free.some(range => {
            const firstQuarter = Math.ceil(Math.max(start, range.start) / quarterHour) * quarterHour
            return firstQuarter + duration <= Math.min(end, range.end)
          })) {
            counts[format] += proposals[format]
          }
        }
      }
      return counts
    },
    forSlot(start: number, end?: number) {
      const counts = emptyCounts()
      if (end === undefined) {
        for (const { format, countAt } of byFormat) counts[format] = countAt(start)
      } else if (end > start) {
        for (const { proposals, free } of owners) {
          if (free.some(range => range.start <= start && end <= range.end)) {
            for (const format of formats) counts[format] += proposals[format]
          }
        }
      }
      return counts
    },
  }
}
