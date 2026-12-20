import type { ProposalPage, ProposalQueries } from '../../ports/queries/proposal_queries.ts'

export function readProposal(
  queries: ProposalQueries,
  forumId: string,
  proposalId: string,
): Promise<ProposalPage | null> {
  return queries.readProposal(forumId, proposalId)
}
