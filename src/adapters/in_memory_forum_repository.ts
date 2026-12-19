import type { Forum } from '../domain/forum.ts'
import type { SessionProposal } from '../domain/session_proposal.ts'
import type { ForumRepository } from '../ports/forum_repository.ts'

export function createInMemoryForumRepository(): ForumRepository {
  const forums = new Map<string, Forum>()
  const proposals = new Map<string, SessionProposal>()

  return {
    async addForum(forum) {
      forums.set(forum.id, forum)
    },
    async findForum(forumId) {
      return forums.get(forumId) ?? null
    },
    async addProposal(proposal) {
      proposals.set(proposal.id, proposal)
    },
    async findProposal(forumId, proposalId) {
      const proposal = proposals.get(proposalId)
      return proposal?.forumId === forumId ? proposal : null
    },
  }
}
