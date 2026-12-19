import { applyForumCommand as executeForum } from '../../src/open_forum/apply_forum_command.ts'
import type { ForumData } from '../../src/open_forum/data.ts'
import type { Format, Session } from '../../src/open_forum/model.ts'
import { projectEditionSessions } from '../../src/open_forum/project_sessions.ts'
import { audienceForSlot as measureAudience, bookingProblem as explainBooking } from '../../src/claim_slot/check_booking.ts'
import { applyCommand as executeEdition } from '../../src/draft_programme/apply_edition_command.ts'
import type { EventCommand, ForumEvent, Round, Slot } from '../../src/view_programme/model.ts'
import type { Interval } from '../../src/time.ts'

export const instant = (time: string, day = '14') => `2026-11-${day}T${time}:00.000Z`
export const fixtureNow = Date.parse(instant('13:00'))
export const applyCommand: typeof executeEdition = (event, actor, command, now = fixtureNow, editions) =>
  executeEdition(event, actor, command, now, editions)
export const applyForumCommand: typeof executeForum = (data, eventId, actor, command, now = fixtureNow) =>
  executeForum(data, eventId, actor, command, now)
export const bookingProblem: typeof explainBooking = (event, actor, sessionId, slotId, now = fixtureNow, editions) =>
  explainBooking(event, actor, sessionId, slotId, now, editions)
export const audienceForSlot: typeof measureAudience = (event, availability, sessionId, slotId, now = fixtureNow, editions) =>
  measureAudience(event, availability, sessionId, slotId, now, editions)

export const range = (from: string, until: string, day?: string): Interval =>
  ({ start: instant(from, day), end: instant(until, day) })
export const slot = (id: string, roomId = 'main', start = '15:00', end = '16:00', format: Format = 'talk'): Slot =>
  ({ id, roomId, format, capacity: format === 'poster' ? 2 : 1, ...range(start, end) })
export const session = (id: string, ownerId: string, format: Format = 'talk'): Session =>
  ({ id, ownerId, format, title: id, description: 'Session description', speakerCredits: '', interested: [ownerId], comments: [] })
export const firstRound = (): Round => ({
  blocks: [
    { id: 'open', kind: 'opening', title: 'Welcome', ...range('14:45', '15:00') },
    { id: 'close', kind: 'closing', title: 'Conclusion', ...range('16:00', '16:15') },
  ],
  slots: [slot('first'), slot('second', 'east'), slot('posters', 'hall', '15:00', '16:00', 'poster')],
})
export function gathering(): ForumEvent {
  return {
    id: 'forum', organizerIds: ['organizer'],
    meetingUrl: '', phase: 'gathering',
    sessionIds: ['a', 'b', 'c'], sessions: [session('a', 'amy'), session('b', 'ben'), session('c', 'clara')],
    rooms: [
      { id: 'main', name: 'Main', kind: 'room', formats: ['talk', 'panel'], destination: '' },
      { id: 'east', name: 'East', kind: 'room', formats: ['talk'], destination: '' },
      { id: 'hall', name: 'Poster hall', kind: 'poster-hall', formats: ['poster'], destination: '' },
    ],
    published: { slots: [], blocks: [] }, draft: { slots: [], blocks: [] }, bookings: [],
  }
}
export const organize = (event: ForumEvent, command: EventCommand) => applyCommand(event, 'organizer', command)
export function booking(): ForumEvent {
  const planning = organize(gathering(), { type: 'begin-planning' })
  const draft = organize(planning, { type: 'draft', round: firstRound() })
  return organize(draft, { type: 'publish', meetingUrl: 'https://example.org/forum' })
}

export function forumData(...events: ForumEvent[]): ForumData {
  return projectEditionSessions({
    events: events.map(event => ({ ...event, sessionIds: event.bookings.map(booking => booking.sessionId) })),
    forums: events.map(event => ({
      id: `${event.id}-forum`, title: 'Forum', description: '', editionIds: [event.id], sessions: event.sessions,
    })),
    availability: [],
    profiles: ['amy', 'ben', 'clara', 'dia', 'organizer'].map(id => ({ id, name: id, handle: `${id}.test` })),
  })
}
