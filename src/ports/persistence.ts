import type { ForumQueries } from './queries/forum_queries.ts'
import type { InterestQueries } from './queries/interest_queries.ts'
import type { SessionQueries } from './queries/session_queries.ts'
import type { BookmarkRepository } from './repositories/bookmark_repository.ts'
import type { ForumRepository } from './repositories/forum_repository.ts'
import type { SessionRepository } from './repositories/session_repository.ts'

export class AppViewUnavailable extends Error {
  constructor() {
    super('A complete public forum snapshot is unavailable.')
  }
}

export interface Persistence {
  readonly bookmarks: BookmarkRepository
  readonly forums: ForumRepository
  readonly sessions: SessionRepository
  readonly forumQueries: ForumQueries
  readonly interestQueries: InterestQueries
  readonly sessionQueries: SessionQueries
}
