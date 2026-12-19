import type { Comment, Format, Session } from '../open_forum/model.ts'
import type { Interval } from '../time.ts'

export type Phase = 'gathering' | 'planning' | 'booking' | 'extension' | 'live'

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
export interface Booking { sessionId: string; slotId: string; openToSwap?: boolean; missed?: true }
export type SlotRequestChoice = 'time' | 'rooms'
export interface SlotRequest { personId: string; choice: SlotRequestChoice; sessionId?: string }

export interface ForumEvent {
  id: string
  organizerIds: string[]
  phase: Phase
  planningStart?: string
  sessions: Session[]
  sessionIds: string[]
  rooms: Room[]
  published: Round
  draft: Round
  bookings: Booking[]
  comments?: Comment[]
  slotRequests?: SlotRequest[]
  meetingUrl: string
}

export type EventCommand =
  | { type: 'book'; sessionId: string; slotId: string; unplannedOnly?: true }
  | { type: 'release'; sessionId: string }
  | { type: 'set-swap'; sessionId: string; slotId: string; open: boolean }
  | { type: 'edition-comment'; text: string }
  | { type: 'room'; room: Room }
  | { type: 'begin-planning'; planningStart?: string }
  | { type: 'begin-extension' }
  | { type: 'end-empty-extension' }
  | { type: 'draft'; round: Round; expected?: Round; newRoom?: Room }
  | { type: 'publish'; expected?: Round; meetingUrl?: string }
  | { type: 'map-room'; roomId: string; destination: string }
  | { type: 'meeting'; url: string }

export type SlotRequestCommand = { type: 'request-slots'; choice: SlotRequestChoice | null; sessionId?: string }
