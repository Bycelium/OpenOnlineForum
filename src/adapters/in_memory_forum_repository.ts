import type { Forum } from '../domain/forum.ts'
import { forumNamesMatch } from '../domain/forum_name.ts'
import type { Session } from '../domain/session.ts'
import { allocateSlug, reservedForumSlugs } from '../domain/slug.ts'
import type { ForumRepository } from '../ports/forum_repository.ts'

export function createInMemoryForumRepository(): ForumRepository {
  const forums = new Map<string, Forum>()
  const forumsBySlug = new Map<string, Forum>()
  const proposals = new Map<string, Session>()

  function findByName(name: string): Forum | null {
    for (const forum of forums.values()) {
      if (forumNamesMatch(forum.name, name)) return forum
    }
    return null
  }

  return {
    async addForum(draft) {
      const existing = findByName(draft.name)
      if (existing) return { ok: false, forum: existing }

      const slug = allocateSlug(draft.name, 'forum', candidate =>
        reservedForumSlugs.has(candidate) || forumsBySlug.has(candidate))
      const forum = { ...draft, slug }
      forums.set(forum.id, forum)
      forumsBySlug.set(slug, forum)
      return { ok: true, value: forum }
    },
    async findForum(forumId) {
      return forums.get(forumId) ?? null
    },
    async findForumByName(name) {
      return findByName(name)
    },
    async findForumBySlug(slug) {
      return forumsBySlug.get(slug) ?? null
    },
    async listForums() {
      return [...forums.values()].sort((left, right) => left.name.localeCompare(right.name))
    },
    async addProposal(draft) {
      const usedSlugs = new Set([...proposals.values()]
        .filter(proposal => proposal.forumId === draft.forumId)
        .map(proposal => proposal.slug))
      const slug = allocateSlug(draft.title, 'session', candidate =>
        candidate === 'propose' || usedSlugs.has(candidate))
      const proposal = { ...draft, slug }
      proposals.set(proposal.id, proposal)
      return proposal
    },
    async findProposal(forumId, proposalId) {
      const proposal = proposals.get(proposalId)
      return proposal?.forumId === forumId ? proposal : null
    },
    async listProposals(forumId) {
      return [...proposals.values()]
        .filter(proposal => proposal.forumId === forumId)
        .reverse()
        .sort((left, right) => Date.parse(right.publishedAt) - Date.parse(left.publishedAt))
        .map(({ id, slug, title, format, author, publishedAt }) => ({ id, slug, title, format, author, publishedAt }))
    },
  }
}
