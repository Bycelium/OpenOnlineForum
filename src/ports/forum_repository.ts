import type { Forum } from '../domain/forum.ts'
import type { Session } from '../domain/session.ts'

export type ProposalSummary = Pick<Session, 'id' | 'slug' | 'title' | 'format' | 'author' | 'publishedAt'>

type AddForumResult = { ok: true; value: Forum } | { ok: false; forum: Forum }

export interface ForumRepository {
  /** Saves with a permanent slug, or returns the forum with the matching name. */
  addForum(forum: Omit<Forum, 'slug'>): Promise<AddForumResult>
  findForum(forumId: string): Promise<Forum | null>
  findForumByName(name: string): Promise<Forum | null>
  findForumBySlug(slug: string): Promise<Forum | null>
  /** Returns all forums ordered alphabetically by name. */
  listForums(): Promise<readonly Forum[]>
  /** Saves with a permanent slug unique within the forum. */
  addProposal(proposal: Omit<Session, 'slug'>): Promise<Session>
  findProposal(forumId: string, proposalId: string): Promise<Session | null>
  /** Returns summaries from newest to oldest, with equal timestamps in reverse publication order. */
  listProposals(forumId: string): Promise<readonly ProposalSummary[]>
}
