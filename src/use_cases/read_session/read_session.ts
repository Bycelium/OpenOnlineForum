import type { SessionPage, SessionQueries } from '../../ports/queries/session_queries.ts'

export function readSession(
  queries: SessionQueries,
  forumId: string,
  sessionId: string,
): Promise<SessionPage | null> {
  return queries.readSession(forumId, sessionId)
}
