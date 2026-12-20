import type { Forum } from '../../domain/forum.ts'
import type { Session } from '../../domain/session.ts'
import type { ForumView } from '../../ports/queries/forum_queries.ts'
import type { ProposalDetails, ProposalSummary } from '../../ports/queries/proposal_queries.ts'

export function forumView({ id, slug, name, description, createdBy }: Forum): ForumView {
  return {
    id,
    slug,
    name,
    ...(description === undefined ? {} : { description }),
    createdBy: { did: createdBy.did, handle: createdBy.handle },
  }
}

function proposalSummary({ id, slug, title, format, author, publishedAt }: Session): ProposalSummary {
  return { id, slug, title, format, author: { did: author.did, handle: author.handle }, publishedAt }
}

export function proposalDetails(proposal: Session): ProposalDetails {
  return { ...proposalSummary(proposal), forumId: proposal.forumId, abstract: proposal.abstract }
}

export function proposalSummaries(proposalsInPublicationOrder: readonly Session[]): readonly ProposalSummary[] {
  return proposalsInPublicationOrder
    .toReversed()
    .sort((left, right) => Date.parse(right.publishedAt) - Date.parse(left.publishedAt))
    .map(proposalSummary)
}
