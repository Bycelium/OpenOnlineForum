import type { ForumQueries } from './queries/forum_queries.ts'
import type { ProposalQueries } from './queries/proposal_queries.ts'
import type { ForumRepository } from './repositories/forum_repository.ts'
import type { ProposalRepository } from './repositories/proposal_repository.ts'

export interface Persistence {
  readonly forums: ForumRepository
  readonly proposals: ProposalRepository
  readonly forumQueries: ForumQueries
  readonly proposalQueries: ProposalQueries
}
