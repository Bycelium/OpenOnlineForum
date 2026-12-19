import { confirmPanelSpeakers } from '../browse_sessions/announce_panel_speakers.ts'
import { createForum } from '../domain/forum.ts'
import { sessionBookings, sessionStatus } from '../claim_slot/check_booking.ts'
import { requestSlots } from '../claim_slot/apply_booking_command.ts'
import { projectBookings } from '../claim_slot/project_bookings.ts'
import { applyCommand } from '../draft_programme/apply_edition_command.ts'
import { createEdition } from '../plan_edition/create_edition.ts'
import { createProposal } from '../propose_session/create_proposal.ts'
import { applyAvailabilityCommand } from '../share_availability/calendar.ts'
import type { ForumEvent } from '../view_programme/model.ts'
import { requireValue } from '../validation.ts'
import { createComment } from './create_comment.ts'
import type { Command, ForumData } from './data.ts'
import type { Forum, ForumCommand, Session } from './model.ts'
import { projectEditionSessions, withForumSessions } from './project_sessions.ts'

function withInterest(session: Session, personId: string, saved: boolean): Session {
  requireValue(typeof saved === 'boolean', 'Choose whether to save interest.')
  const keepInterest = saved || personId === session.ownerId
  if (session.interested.includes(personId) === keepInterest) return session
  const interested = keepInterest ? [...session.interested, personId] : session.interested.filter(id => id !== personId)
  return { ...session, interested }
}

function withComment(session: Session, personId: string, text: string): Session {
  return { ...session, comments: [...session.comments, createComment(personId, text)] }
}

function replaceForum(data: ForumData, updated: Forum): ForumData {
  return projectEditionSessions({ ...data, forums: data.forums.map(forum => forum.id === updated.id ? updated : forum) })
}

function runForumCommand(data: ForumData, actorId: string | null, command: ForumCommand, now: number): ForumData {
  requireValue(actorId && data.profiles.some(profile => profile.id === actorId), 'Sign in to make changes.')
  const forum = data.forums.find(item => item.id === command.forumId)
  requireValue(forum, 'This forum is unavailable.')
  switch (command.type) {
    case 'forum-submit':
      return replaceForum(data, { ...forum, sessions: [...forum.sessions, createProposal(actorId, command)] })
    case 'forum-interest':
    case 'forum-comment':
    case 'forum-confirm-panel-speakers':
    case 'offer-rerun':
    case 'mark-missed': {
      const session = forum.sessions.find(item => item.id === command.sessionId)
      requireValue(session, 'Session does not exist in this forum.')
      if (command.type === 'offer-rerun' || command.type === 'mark-missed') {
        requireValue(session.ownerId === actorId, 'Only the proposal author can make this change.')
        const editions = data.events.filter(event => forum.editionIds.includes(event.id))
        const bookings = sessionBookings(editions, session.id)
        requireValue(!forum.sessions.some(item => item.rerunOf === session.id), 'A rerun has already been offered for this session.')
        if (command.type === 'offer-rerun') {
          requireValue(sessionStatus(bookings, now) === 'Past', 'Offer a rerun after the session has taken place.')
          const rerun = { ...createProposal(actorId, command), rerunOf: session.id }
          return replaceForum(data, { ...forum, sessions: [...forum.sessions, rerun] })
        }
        const record = bookings.find(({ edition, slot }) => edition.id === command.editionId && slot.id === command.slotId)
        requireValue(record && Date.parse(record.slot.end) <= now, 'Only an ended booking can be marked as missed.')
        if (record.booking.missed) return data
        const { openToSwap: _open, ...historical } = record.booking
        const updated: ForumEvent = { ...record.edition, bookings: record.edition.bookings.map(booking =>
          booking === record.booking ? { ...historical, missed: true } : booking) }
        return { ...data, events: data.events.map(edition => edition === record.edition ? updated : edition) }
      }
      const updated = command.type === 'forum-interest' ? withInterest(session, actorId, command.interested)
        : command.type === 'forum-comment' ? withComment(session, actorId, command.text)
          : confirmPanelSpeakers(session, actorId, command.speakerCredits)
      return updated === session ? data : replaceForum(data, { ...forum, sessions: forum.sessions.map(item => item === session ? updated : item) })
    }
  }

  const edition = createEdition(actorId, data.events, command.id)
  return replaceForum({ ...data, events: [...data.events, edition] }, { ...forum, editionIds: [...forum.editionIds, edition.id] })
}

export function applyForumCommand(data: ForumData, eventId: string | null, actorId: string | null, command: Command, now = Date.now()): ForumData {
  if (command.type === 'create-forum') {
    requireValue(actorId && data.profiles.some(profile => profile.id === actorId), 'Sign in to create a forum.')
    const forum = createForum(command)
    requireValue(!data.forums.some(existing => existing.id === forum.id), 'This forum already exists.')
    return { ...data, forums: [...data.forums, { ...forum, editionIds: [], sessions: [] }] }
  }
  if ('forumId' in command) return runForumCommand(data, actorId, command, now)
  if (command.type === 'edit-availability' || command.type === 'restore-availability') {
    return applyAvailabilityCommand(data, actorId, command).data
  }
  const event = data.events.find(item => item.id === eventId)
  requireValue(event, 'This event is unavailable.')
  if (command.type === 'edition-comment') {
    requireValue(actorId && data.profiles.some(profile => profile.id === actorId), 'Sign in to comment on this edition.')
  }

  if (command.type === 'book' || command.type === 'release' || command.type === 'set-swap' || command.type === 'request-slots') {
    const forum = data.forums.find(item => item.editionIds.includes(event.id))
    requireValue(forum, 'This event does not belong to a forum.')
    const editions = data.events.filter(edition => forum.editionIds.includes(edition.id))
    if (command.type === 'request-slots') {
      requireValue(actorId && data.profiles.some(profile => profile.id === actorId), 'Sign in to request slots.')
      const next = requestSlots(event, forum, actorId, command, editions, now)
      return { ...data, events: data.events.map(item => item === event ? next : item) }
    }
    const bookingEvent = withForumSessions(event, forum)
    const updated = applyCommand(bookingEvent, actorId, command, now, editions.map(edition => edition === event ? bookingEvent : edition))
    return projectBookings(data, forum, event, updated, command.type === 'book' ? command.sessionId : undefined)
  }
  let editions = [event]
  if (command.type === 'publish') {
    const forum = data.forums.find(item => item.editionIds.includes(event.id))
    requireValue(forum, 'This event does not belong to a forum.')
    editions = data.events.filter(edition => forum.editionIds.includes(edition.id))
  }
  const next = applyCommand(event, actorId, command, now, editions)
  return { ...data, events: data.events.map(item => item === event ? next : item) }
}
