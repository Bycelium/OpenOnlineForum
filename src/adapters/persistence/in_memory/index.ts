import { isDeepStrictEqual } from 'node:util'
import type { Forum } from '../../../domain/forum.ts'
import { forumNamesMatch } from '../../../domain/forum_name.ts'
import type { Session } from '../../../domain/session.ts'
import { allocateForumSlug, allocateSessionSlug } from '../../../domain/slug.ts'
import type { Persistence } from '../../../ports/persistence.ts'
import { forumView, sessionDetails, sessionSummaries } from './public_views.ts'

export function createInMemoryPersistence(): Persistence {
  const forums = new Map<string, Forum>()
  const forumsBySlug = new Map<string, Forum>()
  const sessions = new Map<string, Session>()
  const bookmarks = new Map<string, Set<string>>()

  function findByName(name: string): Forum | null {
    for (const forum of forums.values()) {
      if (forumNamesMatch(forum.name, name)) return forum
    }
    return null
  }

  function sessionsFor(forumId: string): Session[] {
    return [...sessions.values()].filter(session => session.forumId === forumId)
  }

  function findSession(forumId: string, sessionId: string): Session | null {
    const session = sessions.get(sessionId)
    return session?.forumId === forumId ? session : null
  }

  return {
    bookmarks: {
      async setInterest(did, sessionId, interested) {
        const participants = bookmarks.get(sessionId) ?? new Set<string>()
        if (interested) participants.add(did)
        else participants.delete(did)
        bookmarks.set(sessionId, participants)
      },
    },
    interestQueries: {
      async listInterests(forumId, viewerDid) {
        if (!forums.has(forumId)) return null
        return sessionsFor(forumId).map(({ id, author }) => {
          const participants = new Set(bookmarks.get(id))
          participants.add(author.did)
          return { sessionId: id, count: participants.size, interested: viewerDid !== undefined && participants.has(viewerDid) }
        })
      },
    },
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
    sessions: {
      async addSession({
        id, forumId, title, abstract, estimatedDurationMinutes, presentationLanguage, format, author, publishedAt,
      }) {
        if (!forums.has(forumId)) throw new Error('The requested forum could not be opened.')
        if (sessions.has(id)) throw new Error('The record key already belongs to a session.')
        const usedSlugs = new Set(sessionsFor(forumId).map(session => session.slug))
        const slug = allocateSessionSlug(title, usedSlugs)
        const session = {
          id, slug, forumId, title, abstract, estimatedDurationMinutes, presentationLanguage, format, author, publishedAt,
        }
        sessions.set(id, session)
        return session
      },
      async loadSession(forumId, sessionId) {
        return findSession(forumId, sessionId)
      },
      async updateSession(expected, { title, abstract, estimatedDurationMinutes, presentationLanguage, editedAt }) {
        const session = findSession(expected.forumId, expected.id)
        if (!session || !isDeepStrictEqual(session, expected)) return null
        const revised = { ...session, title, abstract, estimatedDurationMinutes, presentationLanguage, editedAt }
        sessions.set(revised.id, revised)
        return revised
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
    sessionQueries: {
      async listSessions(forumId) {
        return forums.has(forumId) ? sessionSummaries(sessionsFor(forumId)) : null
      },
      async readSession(forumId, sessionId) {
        const forum = forums.get(forumId)
        const session = findSession(forumId, sessionId)
        if (!forum || !session) return null
        return { forum: forumView(forum), session: sessionDetails(session) }
      },
    },
  }
}
