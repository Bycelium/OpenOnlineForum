import assert from 'node:assert/strict'
import { parseForumPath, parseProposalPath } from '../../src/app/paths.ts'
import type { ForumRepository } from '../../src/ports/forum_repository.ts'
import { browseProposals } from '../../src/use_cases/browse_proposals/browse_proposals.ts'
import { readProposal } from '../../src/use_cases/read_proposal/read_proposal.ts'

export async function openForumLink(repository: ForumRepository, path: string) {
  const slug = parseForumPath(path)
  assert.ok(slug)
  const forum = await repository.findForumBySlug(slug)
  assert.ok(forum)
  return forum
}

export async function openProposalLink(repository: ForumRepository, path: string) {
  const link = parseProposalPath(path)
  if (!link) return null
  const forum = await repository.findForumBySlug(link.forumSlug)
  if (!forum) return null
  const proposals = await browseProposals(repository, forum.id)
  const proposal = proposals?.find(proposal => proposal.slug === link.proposalSlug)
  return proposal ? readProposal(repository, forum.id, proposal.id) : null
}
