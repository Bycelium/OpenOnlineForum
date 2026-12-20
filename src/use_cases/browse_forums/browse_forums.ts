import type { ForumQueries, ForumView } from '../../ports/queries/forum_queries.ts'

export function browseForums(queries: ForumQueries): Promise<readonly ForumView[]> {
  return queries.listForums()
}
