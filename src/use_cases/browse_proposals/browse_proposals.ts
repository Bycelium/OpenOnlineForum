import type { ProposalQueries, ProposalSummary } from '../../ports/queries/proposal_queries.ts'

export function browseProposals(
  queries: ProposalQueries,
  forumId: string,
): Promise<readonly ProposalSummary[] | null> {
  return queries.listProposals(forumId)
}
