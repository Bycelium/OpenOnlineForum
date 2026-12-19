import type { Forum } from '../open_forum/model.ts'
import { editionStage } from '../plan_edition/edition_stage.ts'
import { requireValue } from '../validation.ts'
import type { EventCommand, ForumEvent, SlotRequestCommand } from '../view_programme/model.ts'
import { activeBooking, bookingProblem, findSession, sessionBookings, sessionStatus } from './check_booking.ts'

type BookingCommand = Extract<EventCommand, { type: 'book' | 'release' | 'set-swap' }>

function requireBookingPhase(event: ForumEvent, now: number): void {
  const stage = editionStage(event, now)
  requireValue(stage !== 'past', 'This programme has ended.')
  requireValue(stage === 'confirmed', 'This action is unavailable in the current phase.')
}

export function applyBookingCommand(event: ForumEvent, actorId: string, command: BookingCommand,
  now: number, editions: ForumEvent[]): ForumEvent {
  switch (command.type) {
    case 'book': {
      const message = bookingProblem(event, actorId, command.sessionId, command.slotId, now, editions)
      if (message) throw new Error(message)
      const current = activeBooking(event, command.sessionId, now)
      requireValue(!command.unplannedOnly || !current, 'This session already has a slot.')
      const bookings = event.bookings.filter(booking => booking !== current)
      return { ...event, bookings: [...bookings, current?.slotId === command.slotId ? current : { sessionId: command.sessionId, slotId: command.slotId }] }
    }
    case 'release': {
      requireBookingPhase(event, now)
      requireValue(findSession(event, command.sessionId).ownerId === actorId, 'Only the owner can release this booking.')
      const booking = activeBooking(event, command.sessionId, now)
      requireValue(booking, 'Only a current booking can be released.')
      return { ...event, bookings: event.bookings.filter(item => item !== booking) }
    }
    case 'set-swap': {
      requireBookingPhase(event, now)
      requireValue(findSession(event, command.sessionId).ownerId === actorId, 'Only the owner can change the swap signal.')
      const booking = activeBooking(event, command.sessionId, now)
      requireValue(booking?.slotId === command.slotId, 'This booking changed. Review the current slot to update the swap signal.')
      requireValue(typeof command.open === 'boolean', 'Choose whether the booking is open to swap.')
      return { ...event, bookings: event.bookings.map(item => item === booking ? { ...item, openToSwap: command.open } : item) }
    }
  }
}

export function requestSlots(event: ForumEvent, forum: Forum, actorId: string, { choice, sessionId }: SlotRequestCommand,
  editions: ForumEvent[], now: number): ForumEvent {
  requireBookingPhase(event, now)
  requireValue(choice === null || choice === 'time' || choice === 'rooms', 'Choose a slot request.')
  if (sessionId !== undefined) {
    const session = forum.sessions.find(item => item.id === sessionId)
    requireValue(session, 'Choose a proposal from this forum.')
    requireValue(session.ownerId === actorId, 'Only the proposal owner can request slots for the proposal.')
    requireValue(choice === null || sessionStatus(sessionBookings(editions, sessionId), now) === 'Unplanned',
      'Only unplanned sessions can request more slots.')
  }
  const slotRequests = (event.slotRequests ?? []).filter(request => request.personId !== actorId)
  if (choice !== null) slotRequests.push({ personId: actorId, choice, ...(sessionId === undefined ? {} : { sessionId }) })
  return { ...event, slotRequests }
}
