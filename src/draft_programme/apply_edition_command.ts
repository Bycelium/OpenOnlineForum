import { validFormat } from '../open_forum/model.ts'
import { editionStage, publicationProblem } from '../plan_edition/edition_stage.ts'
import { parallelRoomProblem, venueLink } from '../plan_edition/edition_venue.ts'
import { nonempty, requireValue } from '../validation.ts'
import { applyBookingCommand } from '../claim_slot/apply_booking_command.ts'
import { postEditionComment } from '../discuss_edition/post_edition_comment.ts'
import type { EventCommand, ForumEvent, Phase, Room } from '../view_programme/model.ts'
import { checkRoomSlot, roomsRequiringDestinations } from './configure_rooms.ts'
import { draftMatches, previewProgramme, validateItems } from './preview_programme.ts'

function allowedPhase(event: ForumEvent, ...phases: Phase[]): void {
  requireValue(phases.includes(event.phase), 'This action is unavailable in the current phase.')
}

function meetingLink(value: string): string {
  const link = venueLink(value)
  requireValue(link, 'Enter an HTTP or HTTPS meeting URL.')
  return link
}

function withRooms(event: ForumEvent, rooms: Room[]): ForumEvent {
  const problem = parallelRoomProblem(rooms, event.published.slots)
  requireValue(!problem, problem ?? '')
  return { ...event, rooms }
}

export function applyCommand(event: ForumEvent, actorId: string | null, command: EventCommand, now = Date.now(), editions = [event]): ForumEvent {
  requireValue(actorId, 'Sign in to make changes.')
  if (command.type === 'edition-comment') return postEditionComment(event, actorId, command.text, now)
  const stage = editionStage(event, now)
  requireValue(stage !== 'past', 'This programme has ended.')
  requireValue(stage !== 'live', 'The programme has opened. This action is unavailable in the current phase.')
  switch (command.type) {
    case 'book':
    case 'release':
    case 'set-swap':
      return applyBookingCommand(event, actorId, command, now, editions)
  }

  requireValue(event.organizerIds.includes(actorId), 'Only an organizer can make this change.')
  switch (command.type) {
    case 'room': {
      allowedPhase(event, 'gathering', 'planning', 'extension')
      const room = { ...command.room, name: nonempty(command.room.name, 'a room name'),
        formats: [...new Set(command.room.formats)], destination: command.room.destination.trim() }
      nonempty(room.id, 'a room ID')
      requireValue(room.kind === 'room' || room.kind === 'poster-hall', 'Choose a room type.')
      requireValue(room.formats.length, 'Enable at least one format for the room.')
      room.formats.forEach(validFormat)
      requireValue(room.kind === 'poster-hall'
        ? room.formats.every(f => f === 'poster') : !room.formats.includes('poster'),
      'Use a poster hall for posters and a standard room for other formats.')
      const old = event.rooms.find(r => r.id === room.id)
      if (old && (event.published.slots.length || event.published.blocks.length) && roomsRequiringDestinations(event).has(room.id)) {
        requireValue(room.name === old.name && room.kind === old.kind && room.formats.length === old.formats.length &&
          room.formats.every(f => old.formats.includes(f)), 'A published room must keep its name, type and formats.')
      }
      const rooms = old ? event.rooms.map(r => r.id === room.id ? room : r) : [...event.rooms, room]
      const updated = withRooms(event, rooms)
      event.draft.slots.filter(s => s.roomId === room.id).forEach(s => checkRoomSlot(updated, s))
      return updated
    }
    case 'begin-planning': {
      allowedPhase(event, 'gathering')
      const rooms: Room[] = event.rooms.length ? event.rooms : [{
        id: crypto.randomUUID(), name: 'Main stage', kind: 'room', formats: ['talk', 'panel', 'workshop'], destination: '',
      }]
      if (command.planningStart === undefined) return { ...event, phase: 'planning', rooms }
      const start = Date.parse(command.planningStart)
      requireValue(Number.isFinite(start) && /T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/.test(command.planningStart),
        'Choose a valid planning date.')
      return { ...event, phase: 'planning', rooms, planningStart: new Date(start).toISOString() }
    }
    case 'begin-extension':
      allowedPhase(event, 'booking')
      return { ...event, phase: 'extension' }
    case 'end-empty-extension':
      allowedPhase(event, 'extension')
      requireValue(!event.draft.slots.length && !event.draft.blocks.length, 'Remove the draft programme items before ending the round.')
      return { ...event, phase: 'booking' }
    case 'draft': {
      allowedPhase(event, 'planning', 'extension')
      if (command.expected) requireValue(draftMatches(event.draft, command.expected), 'The draft changed. Review the current programme.')
      let updated = event
      if (command.newRoom) {
        const room = command.newRoom
        requireValue(!event.rooms.some(existing => existing.id === room.id), 'This room already exists.')
        updated = applyCommand(event, actorId, { type: 'room', room }, now)
      }
      validateItems(updated, command.round)
      return { ...updated, draft: structuredClone(command.round) }
    }
    case 'publish': {
      allowedPhase(event, 'planning', 'extension')
      if (command.expected) requireValue(draftMatches(event.draft, command.expected), 'The draft changed. Review the current programme before publishing.')
      const { round, problems } = previewProgramme(event)
      requireValue(!problems.length, problems[0])
      const meetingUrl = command.meetingUrl === undefined ? event.meetingUrl : meetingLink(command.meetingUrl)
      const problem = publicationProblem({ ...event, meetingUrl }, editions, now, round)
      requireValue(!problem, problem ?? '')
      return { ...event, meetingUrl, phase: 'booking', published: round, draft: { slots: [], blocks: [] } }
    }
    case 'map-room': {
      allowedPhase(event, 'gathering', 'planning', 'booking', 'extension')
      requireValue(event.rooms.some(r => r.id === command.roomId), 'Select a room in this event.')
      const destination = command.destination.trim()
      return withRooms(event, event.rooms.map(r => r.id === command.roomId ? { ...r, destination } : r))
    }
    case 'meeting': {
      allowedPhase(event, 'gathering', 'planning', 'booking', 'extension')
      return { ...event, meetingUrl: meetingLink(command.url) }
    }
  }
}
