import type { SessionQueries, SessionSummary } from '../../ports/queries/session_queries.ts'

export function browseSessions(
  queries: SessionQueries,
  forumId: string,
): Promise<readonly SessionSummary[] | null> {
  return queries.listSessions(forumId)
}
