import type { Interval } from '../time.ts'

export interface Availability {
  personId: string
  ranges: Interval[]
  answered: Interval[]
  tentative?: Interval[]
}
export type AvailabilityStatus = 'available' | 'maybe' | 'unavailable' | 'unknown'
export interface AvailabilityChange extends Interval {
  before: AvailabilityStatus
  after: AvailabilityStatus
}
export type AvailabilityCommand =
  | { type: 'edit-availability'; ranges: Interval[]; status: AvailabilityStatus; preserveAvailable?: true }
  | { type: 'restore-availability'; changes: AvailabilityChange[] }
