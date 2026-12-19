import type { Availability, AvailabilityCommand } from '../share_availability/model.ts'
import type { EventCommand, ForumEvent, SlotRequestCommand } from '../view_programme/model.ts'
import type { Forum, ForumCommand, Profile } from './model.ts'

export interface ForumData {
  events: ForumEvent[]
  forums: Forum[]
  profiles: Profile[]
  availability: Availability[]
}

export type Command = EventCommand | ForumCommand | AvailabilityCommand | SlotRequestCommand
  | { type: 'create-forum'; id: string; title: string; description: string }
