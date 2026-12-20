import type { ForumQueries } from './queries/forum_queries.ts'
import type { SessionQueries } from './queries/session_queries.ts'
import type { ForumRepository } from './repositories/forum_repository.ts'
import type { SessionRepository } from './repositories/session_repository.ts'

export interface Persistence {
  readonly forums: ForumRepository
  readonly sessions: SessionRepository
  readonly forumQueries: ForumQueries
  readonly sessionQueries: SessionQueries
}
