import type { Identity } from './identity.ts'

export const sessionFormatLabels = {
  talk: 'Talk',
  panel: 'Panel',
  workshop: 'Workshop',
  poster: 'Poster',
} as const

export type SessionFormat = keyof typeof sessionFormatLabels
export const sessionFormats: readonly SessionFormat[] = Object.keys(sessionFormatLabels) as SessionFormat[]

export interface SessionProposal {
  readonly id: string
  readonly forumId: string
  readonly title: string
  readonly abstract: string
  readonly format: SessionFormat
  readonly speakerCredits?: string
  readonly author: Identity
}
