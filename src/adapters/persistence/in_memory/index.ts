import type { Forum } from '../../../domain/forum.ts'
import { forumNamesMatch } from '../../../domain/forum_name.ts'
import type { Session } from '../../../domain/session.ts'
import { allocateForumSlug, allocateProposalSlug } from '../../../domain/slug.ts'
import type { Persistence } from '../../../ports/persistence.ts'
import { forumView, proposalDetails, proposalSummaries } from '../public_views.ts'

export function createInMemoryPersistence(): Persistence {
  const forums = new Map<string, Forum>()
  const forumsBySlug = new Map<string, Forum>()
  const proposals = new Map<string, Session>()

  function findByName(name: string): Forum | null {
    for (const forum of forums.values()) {
      if (forumNamesMatch(forum.name, name)) return forum
    }
    return null
  }

  function proposalsFor(forumId: string): Session[] {
    return [...proposals.values()].filter(proposal => proposal.forumId === forumId)
  }

  return {
    forums: {
      async addForum(draft) {
        const existing = findByName(draft.name)
        if (existing) return { ok: false, forum: existing }

        const slug = allocateForumSlug(draft.name, forumsBySlug)
        const forum = { ...draft, slug }
        forums.set(forum.id, forum)
        forumsBySlug.set(slug, forum)
        return { ok: true, value: forum }
      },
      async loadForum(forumId) {
        return forums.get(forumId) ?? null
      },
    },
    proposals: {
      async addProposal(draft) {
        if (!forums.has(draft.forumId)) throw new Error('The requested forum could not be opened.')
        const usedSlugs = new Set(proposalsFor(draft.forumId).map(proposal => proposal.slug))
        const slug = allocateProposalSlug(draft.title, usedSlugs)
        const proposal = { ...draft, slug }
        proposals.set(proposal.id, proposal)
        return proposal
      },
    },
    forumQueries: {
      async listForums() {
        return [...forums.values()]
          .sort((left, right) => left.name.localeCompare(right.name))
          .map(forumView)
      },
      async findForumBySlug(slug) {
        const forum = forumsBySlug.get(slug)
        return forum ? forumView(forum) : null
      },
      async findForumByName(name) {
        const forum = findByName(name)
        return forum && forumView(forum)
      },
    },
    proposalQueries: {
      async listProposals(forumId) {
        return forums.has(forumId) ? proposalSummaries(proposalsFor(forumId)) : null
      },
      async readProposal(forumId, proposalId) {
        const forum = forums.get(forumId)
        const proposal = proposals.get(proposalId)
        if (!forum || proposal?.forumId !== forumId) return null
        return { forum: forumView(forum), proposal: proposalDetails(proposal) }
      },
    },
  }
}
