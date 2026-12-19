import type { Forum } from '../domain/forum.ts'
import type { SessionProposal } from '../domain/session_proposal.ts'

export interface ForumRepository {
  addForum(forum: Forum): Promise<void>
  findForum(forumId: string): Promise<Forum | null>
  addProposal(proposal: SessionProposal): Promise<void>
  findProposal(forumId: string, proposalId: string): Promise<SessionProposal | null>
}
