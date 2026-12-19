import type { Session } from '../open_forum/model.ts'
import { isBookingOpen } from '../plan_edition/edition_stage.ts'
import type { Availability } from '../share_availability/model.ts'
import type { ForumEvent } from '../view_programme/model.ts'
import { activeBooking, audienceForSlot, bookingProblem, sessionBookings, sessionStatus } from './check_booking.ts'

export type SlotChoice = { kind: 'current' } | { kind: 'blocked'; reason: string } |
  { kind: 'available'; audience: ReturnType<typeof audienceForSlot> }

export function proposalsForSlot(event: ForumEvent, actorId: string | null, slotId: string, now = Date.now(), editions = [event]) {
  return event.sessions.filter(proposal => proposal.ownerId === actorId &&
    sessionStatus(sessionBookings(editions, proposal.id), now) === 'Unplanned' &&
    !bookingProblem(event, actorId, proposal.id, slotId, now, editions))
}

export function slotChoices(event: ForumEvent, availability: Availability[], actorId: string, session: Session,
  now = Date.now(), editions = [event]) {
  const choices = new Map<string, SlotChoice>()
  if (session.ownerId !== actorId || !isBookingOpen(event, now)) return choices
  const current = activeBooking(event, session.id, now)?.slotId
  for (const slot of event.published.slots) {
    if (slot.id === current) choices.set(slot.id, { kind: 'current' })
    else if (slot.format === session.format) {
      const reason = bookingProblem(event, actorId, session.id, slot.id, now, editions)
      choices.set(slot.id, reason ? { kind: 'blocked', reason } : {
        kind: 'available', audience: audienceForSlot(event, availability, session.id, slot.id, now, editions),
      })
    }
  }
  return choices
}
