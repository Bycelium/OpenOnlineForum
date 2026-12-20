import assert from 'node:assert/strict'
import { parseForumPath, parseSessionPath } from '../../src/app/paths.ts'
import type { ForumQueries } from '../../src/ports/queries/forum_queries.ts'
import type { SessionQueries } from '../../src/ports/queries/session_queries.ts'
import { browseSessions } from '../../src/use_cases/browse_sessions/browse_sessions.ts'
import { readSession } from '../../src/use_cases/read_session/read_session.ts'

export async function openForumLink(queries: ForumQueries, path: string) {
  const slug = parseForumPath(path)
  assert.ok(slug)
  const forum = await queries.findForumBySlug(slug)
  assert.ok(forum)
  return forum
}

export async function openSessionLink(
  { forumQueries, sessionQueries }: { forumQueries: ForumQueries; sessionQueries: SessionQueries },
  path: string,
) {
  const link = parseSessionPath(path)
  if (!link) return null
  const forum = await forumQueries.findForumBySlug(link.forumSlug)
  if (!forum) return null
  const sessions = await browseSessions(sessionQueries, forum.id)
  const session = sessions?.find(session => session.slug === link.sessionSlug)
  return session ? readSession(sessionQueries, forum.id, session.id) : null
}
