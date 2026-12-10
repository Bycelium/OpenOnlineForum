export const formats = ['talk', 'panel', 'workshop', 'poster'] as const
export type Format = typeof formats[number]
export type Phase = 'gathering' | 'planning' | 'booking' | 'extension' | 'live'

export interface Profile { id: string; name: string; handle: string }
export interface Interval { start: string; end: string }
export interface PollWindow extends Interval { id: string; label: string }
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
export interface ForumEvent {
  id: string
  title: string
  description: string
  organizerIds: string[]
  phase: Phase
  windows: PollWindow[]
  availabilityRespondents: string[]
  sessions: Session[]
  rooms: Room[]
  published: Round
  draft: Round
  bookings: Booking[]
  meetingUrl: string
}

export interface ForumData {
  events: ForumEvent[]
  profiles: Profile[]
  availability: Availability[]
}

export type EventCommand =
  | { type: 'submit'; title: string; description: string; format: Format; speakers: string[] }
  | { type: 'interest'; sessionId: string }
  | { type: 'comment'; sessionId: string; text: string }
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

export type Command = EventCommand | ({ type: 'edit-availability' } & AvailabilityEdit)
