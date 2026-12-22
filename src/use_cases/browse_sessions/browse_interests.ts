import type { Account } from '../../domain/account.ts'
import type { InterestQueries, SessionInterest } from '../../ports/queries/interest_queries.ts'

export function browseInterests(
  queries: InterestQueries,
  forumId: string,
  viewer: Account | null,
): Promise<readonly SessionInterest[] | null> {
  return queries.listInterests(forumId, viewer?.did)
}
