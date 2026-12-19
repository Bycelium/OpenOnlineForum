import type { AvailabilityChange } from '../share_availability/model.ts'
import type { Command, ForumData } from './data.ts'

export interface BookingExpectation {
  actorId: string
  sessionId: string
  slotId: string | null
}

export interface ForumRequest {
  actorId: string | null
  editionId: string | null
  command: Command
  booking?: BookingExpectation
}

export interface ForumResult {
  data: ForumData
  undo: AvailabilityChange[]
}

export interface ForumRepository {
  load(): Promise<ForumData>
  execute(request: ForumRequest): Promise<ForumResult>
  /** Observe changes made outside this repository instance. */
  subscribe(onChange: () => void): () => void
}

export interface IdentityProvider {
  current(): string | null
  select(id: string | null): void
}
