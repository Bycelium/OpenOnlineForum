import { availabilityForInterval } from '../share_availability/calendar.ts'
import type { Availability } from '../share_availability/model.ts'
import type { Session } from '../open_forum/model.ts'
import { isBookingOpen } from '../plan_edition/edition_stage.ts'
import { overlaps } from '../time.ts'
import { requireValue } from '../validation.ts'
import type { Booking, ForumEvent, Slot } from '../view_programme/model.ts'

export type SessionBooking = { edition: ForumEvent; booking: Booking; slot: Slot }
export type SessionStatus = 'Unplanned' | 'Planned' | 'Past'

export function sessionBookings(events: ForumEvent[], sessionId: string): SessionBooking[] {
  return events.flatMap(edition => edition.bookings.flatMap(booking => {
    if (booking.sessionId !== sessionId) return []
    const slot = edition.published.slots.find(item => item.id === booking.slotId)
    return slot ? [{ edition, booking, slot }] : []
  })).sort((a, b) => Date.parse(b.slot.end) - Date.parse(a.slot.end))
}

export function activeBooking(event: ForumEvent, sessionId: string, now = Date.now()) {
  return sessionBookings([event], sessionId).find(({ booking, slot }) => !booking.missed && Date.parse(slot.end) > now)?.booking
}

export function sessionStatus(bookings: SessionBooking[], now = Date.now()): SessionStatus {
  if (bookings.some(({ booking, slot }) => !booking.missed && Date.parse(slot.end) > now)) return 'Planned'
  return bookings.some(({ booking }) => !booking.missed) ? 'Past' : 'Unplanned'
}

export function canBookProposal(editions: ForumEvent[], event: ForumEvent, sessionId: string, now = Date.now()) {
  return sessionBookings(editions, sessionId).every(({ edition, booking, slot }) =>
    booking.missed || (edition.id === event.id && Date.parse(slot.end) > now))
}

export function findSession(event: ForumEvent, id: string): Session {
  const session = event.sessions.find(s => s.id === id)
  requireValue(session, 'Session does not exist in this event.')
  return session
}

export function bookingProblem(event: ForumEvent, actorId: string | null, sessionId: string, slotId: string,
  now = Date.now(), editions = [event]): string | null {
  if (!actorId) return 'Sign in to book a slot.'
  if (!isBookingOpen(event, now)) return 'Booking is closed.'
  const session = event.sessions.find(s => s.id === sessionId)
  if (!session || session.ownerId !== actorId) return 'Only the session owner can book or move this session.'
  const slot = event.published.slots.find(s => s.id === slotId)
  if (!slot) return 'Select a published slot.'
  if (Date.parse(slot.end) <= now) return 'This slot has already ended.'
  if (!canBookProposal(editions, event, sessionId, now)) {
    return sessionStatus(sessionBookings(editions, sessionId), now) === 'Past'
      ? 'This session has already taken place. Offer a rerun to propose it again.'
      : 'This session already has a slot in another edition.'
  }
  if (slot.format !== session.format) return 'This slot uses another session format.'
  const others = event.bookings.filter(b => !b.missed && b.sessionId !== sessionId)
  if (others.filter(b => b.slotId === slotId).length >= slot.capacity) return 'This slot is full.'
  for (const edition of editions) {
    const conflict = presenterConflict(edition, session, slot, now)
    if (conflict) return conflict
  }
  return null
}

export function presenterConflict(event: ForumEvent, session: Session, slot: Slot, now: number): string | null {
  for (const booking of event.bookings) {
    if (booking.missed || booking.sessionId === session.id) continue
    const otherSlot = event.published.slots.find(s => s.id === booking.slotId)
    const other = event.sessions.find(s => s.id === booking.sessionId)
    if (other && otherSlot && Date.parse(otherSlot.end) > now && overlaps(slot, otherSlot) &&
      other.ownerId === session.ownerId)
      return `You’re already booked for “${other.title}”.`
  }
  return null
}

export function audienceForSlot(event: ForumEvent, availability: Availability[], sessionId: string, slotId: string,
  now = Date.now(), editions = [event]) {
  const session = findSession(event, sessionId)
  const slot = event.published.slots.find(s => s.id === slotId)
  requireValue(slot, 'Select a published slot.')
  const counts = availabilityForInterval(availability, slot, session.interested)
  const clashing = new Set<string>()
  const interested = new Set(session.interested)
  const conflicts: { sessionId: string; title: string; count: number }[] = []
  const counted = new Set<string>()
  for (const edition of editions) {
    for (const booking of edition.bookings) {
      if (booking.missed || booking.sessionId === sessionId || counted.has(booking.sessionId) ||
        (edition.id === event.id && booking.slotId === slotId)) continue
      const bookedSlot = edition.published.slots.find(s => s.id === booking.slotId)
      if (!bookedSlot || Date.parse(bookedSlot.end) <= now || !overlaps(slot, bookedSlot)) continue
      const booked = findSession(edition, booking.sessionId)
      const shared = [...new Set(booked.interested)].filter(id => interested.has(id))
      if (shared.length) {
        conflicts.push({ sessionId: booked.id, title: booked.title, count: shared.length })
        shared.forEach(id => clashing.add(id))
      }
      counted.add(booked.id)
    }
  }
  return { ...counts, clashing: clashing.size, conflicts }
}
