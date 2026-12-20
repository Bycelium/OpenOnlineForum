import type { ForumView } from './forum_queries.ts'

export interface ProposalSummary {
  readonly id: string
  readonly slug: string
  readonly title: string
  readonly format: 'talk'
  readonly author: { readonly did: string; readonly handle: string }
  readonly publishedAt: string
}

export interface ProposalDetails extends ProposalSummary {
  readonly forumId: string
  readonly abstract: string
}

export interface ProposalPage {
  readonly forum: ForumView
  readonly proposal: ProposalDetails
}

export interface ProposalQueries {
  /** Returns newest first, with equal timestamps in reverse publication order, or null for a missing forum. */
  listProposals(forumId: string): Promise<readonly ProposalSummary[] | null>
  readProposal(forumId: string, proposalId: string): Promise<ProposalPage | null>
}
