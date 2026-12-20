import assert from 'node:assert/strict'
import { parseForumPath, parseProposalPath } from '../../src/app/paths.ts'
import type { ForumQueries } from '../../src/ports/queries/forum_queries.ts'
import type { ProposalQueries } from '../../src/ports/queries/proposal_queries.ts'
import { browseProposals } from '../../src/use_cases/browse_proposals/browse_proposals.ts'
import { readProposal } from '../../src/use_cases/read_proposal/read_proposal.ts'

export async function openForumLink(queries: ForumQueries, path: string) {
  const slug = parseForumPath(path)
  assert.ok(slug)
  const forum = await queries.findForumBySlug(slug)
  assert.ok(forum)
  return forum
}

export async function openProposalLink(
  { forumQueries, proposalQueries }: { forumQueries: ForumQueries; proposalQueries: ProposalQueries },
  path: string,
) {
  const link = parseProposalPath(path)
  if (!link) return null
  const forum = await forumQueries.findForumBySlug(link.forumSlug)
  if (!forum) return null
  const proposals = await browseProposals(proposalQueries, forum.id)
  const proposal = proposals?.find(proposal => proposal.slug === link.proposalSlug)
  return proposal ? readProposal(proposalQueries, forum.id, proposal.id) : null
}
