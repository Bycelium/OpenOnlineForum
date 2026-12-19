import type { ForumIdentity } from '../domain/forum.ts'
import { requireValue } from '../validation.ts'

export const formats = ['talk', 'panel', 'workshop', 'poster'] as const
export type Format = typeof formats[number]
export const deferredPanelSpeakerStatuses = ['undecided', 'later'] as const
export type DeferredPanelSpeakerStatus = typeof deferredPanelSpeakerStatuses[number]

export function validFormat(format: Format): void {
  requireValue(formats.includes(format), 'Choose a supported session format.')
}

export interface Profile { id: string; name: string; handle: string }
export interface Comment { id: string; personId: string; text: string; createdAt: string }

export interface Session {
  id: string
  title: string
  description: string
  format: Format
  ownerId: string
  speakerCredits: string
  panelSpeakers?: DeferredPanelSpeakerStatus
  rerunOf?: string
  interested: string[]
  comments: Comment[]
}

export interface Forum extends ForumIdentity {
  editionIds: string[]
  sessions: Session[]
}

export type SessionProposal = Pick<Session, 'title' | 'description' | 'format' | 'speakerCredits' | 'panelSpeakers'>

export type ForumCommand = { forumId: string } & (
  | ({ type: 'forum-submit' } & SessionProposal)
  | { type: 'forum-interest'; sessionId: string; interested: boolean }
  | ({ type: 'offer-rerun'; sessionId: string } & SessionProposal)
  | { type: 'mark-missed'; sessionId: string; editionId: string; slotId: string }
  | { type: 'forum-comment'; sessionId: string; text: string }
  | { type: 'forum-confirm-panel-speakers'; sessionId: string; speakerCredits: string }
  | { type: 'create-edition'; id: string }
)
