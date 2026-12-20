import type { ForumView } from './forum_queries.ts'

export interface SessionSummary {
  readonly id: string
  readonly slug: string
  readonly title: string
  readonly format: 'talk'
  readonly author: { readonly did: string; readonly handle: string }
  readonly publishedAt: string
}

export interface SessionDetails extends SessionSummary {
  readonly forumId: string
  readonly abstract: string
  readonly estimatedDurationMinutes: number
  readonly presentationLanguage: string
  readonly editedAt?: string
}

export interface SessionPage {
  readonly forum: ForumView
  readonly session: SessionDetails
}

export interface SessionQueries {
  /** Returns newest first, with equal timestamps in reverse publication order, or null for a missing forum. */
  listSessions(forumId: string): Promise<readonly SessionSummary[] | null>
  readSession(forumId: string, sessionId: string): Promise<SessionPage | null>
}
