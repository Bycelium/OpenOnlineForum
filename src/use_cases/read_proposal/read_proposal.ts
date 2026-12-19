import type { Forum } from '../../domain/forum.ts'
import type { Session } from '../../domain/session.ts'
import type { ForumRepository } from '../../ports/forum_repository.ts'

export async function readProposal(
  repository: ForumRepository,
  forumId: string,
  proposalId: string,
): Promise<{ forum: Forum; proposal: Session } | null> {
  const proposal = await repository.findProposal(forumId, proposalId)
  if (!proposal) return null

  const forum = await repository.findForum(forumId)
  return forum && { forum, proposal }
}
