import type { ForumRepository, ProposalSummary } from '../../ports/forum_repository.ts'

export async function browseProposals(
  repository: ForumRepository,
  forumId: string,
): Promise<readonly ProposalSummary[] | null> {
  if (!await repository.findForum(forumId)) return null
  return repository.listProposals(forumId)
}
