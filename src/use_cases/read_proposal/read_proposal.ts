import type { Forum } from '../../domain/forum.ts'
import type { SessionProposal } from '../../domain/session_proposal.ts'
import type { ForumRepository } from '../../ports/forum_repository.ts'

export async function readProposal(
  repository: ForumRepository,
  forumId: string,
  proposalId: string,
): Promise<{ forum: Forum; proposal: SessionProposal } | null> {
  const proposal = await repository.findProposal(forumId, proposalId)
  if (!proposal) return null

  const forum = await repository.findForum(forumId)
  return forum && { forum, proposal }
}
