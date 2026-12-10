export const formats = ['talk', 'panel', 'workshop', 'poster'] as const
export type Format = typeof formats[number]
export type Phase = 'gathering' | 'planning' | 'booking' | 'extension' | 'live'

export interface Profile { id: string; name: string; handle: string }
export interface Interval { start: string; end: string }
export interface PollWindow extends Interval { id: string; label: string; dateOnly?: true }
export interface Availability {
  personId: string
  ranges: Interval[]
  answered: Interval[]
}
export interface AvailabilityEdit {
  ranges: Interval[]
  available: boolean
}
export interface Session {
  id: string
  title: string
  description: string
  format: Format
  ownerId: string
  speakers: string[]
  interested: string[]
  comments: { id: string; personId: string; text: string; createdAt: string }[]
}
export interface Room {
  id: string
  name: string
  formats: Format[]
  kind: 'room' | 'poster-hall'
  destination: string
}
export interface Slot extends Interval {
  id: string
  roomId: string
  format: Format
  capacity: number
}
export interface GlobalBlock extends Interval {
  id: string
  kind: 'opening' | 'plenary' | 'break' | 'closing'
  title: string
}
export interface Round {
  slots: Slot[]
  blocks: GlobalBlock[]
}
export interface Booking { sessionId: string; slotId: string }
export interface Forum {
  id: string
  title: string
  description: string
  organizerIds: string[]
  editionIds: string[]
  sessions: Session[]
  sessionTarget: number
}
export interface ForumEvent {
  id: string
  title: string
  description: string
  organizerIds: string[]
  phase: Phase
  windows: PollWindow[]
  availabilityRespondents: string[]
  sessions: Session[]
  sessionIds: string[]
  rooms: Room[]
  published: Round
  draft: Round
  bookings: Booking[]
  meetingUrl: string
}

export interface ForumData {
  events: ForumEvent[]
  forums: Forum[]
  profiles: Profile[]
  availability: Availability[]
}

export type EventCommand =
  | { type: 'book'; sessionId: string; slotId: string; unplannedOnly?: true }
  | { type: 'release'; sessionId: string }
  | { type: 'window'; window: PollWindow }
  | { type: 'room'; room: Room }
  | { type: 'begin-planning' }
  | { type: 'begin-extension' }
  | { type: 'end-empty-extension' }
  | { type: 'draft'; round: Round }
  | { type: 'publish' }
  | { type: 'map-room'; roomId: string; destination: string }
  | { type: 'meeting'; url: string }
  | { type: 'freeze' }

export type SessionProposal = Pick<Session, 'title' | 'description' | 'format' | 'speakers'>

export type ForumCommand = { forumId: string } & (
  | ({ type: 'forum-submit' } & SessionProposal)
  | { type: 'forum-interest'; sessionId: string }
  | { type: 'forum-comment'; sessionId: string; text: string }
  | { type: 'set-session-target'; target: number }
  | { type: 'create-edition'; id: string; title: string }
  | { type: 'enroll-session'; editionId: string; sessionId: string }
)

export type Command = EventCommand | ForumCommand | ({ type: 'edit-availability' } & AvailabilityEdit)
