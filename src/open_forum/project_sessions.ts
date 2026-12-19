import { sessionBookings, sessionStatus } from '../claim_slot/check_booking.ts'
import type { ForumEvent } from '../view_programme/model.ts'
import type { ForumData } from './data.ts'
import type { Forum } from './model.ts'

export function withForumSessions(edition: ForumEvent, forum: Forum): ForumEvent {
  return { ...edition, sessions: forum.sessions }
}

export function waitingProposals(forum: Forum, events: ForumEvent[], now = Date.now()) {
  const editions = events.filter(event => forum.editionIds.includes(event.id))
  return forum.sessions.filter(session => sessionStatus(sessionBookings(editions, session.id), now) === 'Unplanned')
}

export function forumAvailabilityParticipants(forum: Forum, events: ForumEvent[], now = Date.now()) {
  const editions = events.filter(event => forum.editionIds.includes(event.id))
  return [...new Set(forum.sessions.flatMap(session =>
    sessionStatus(sessionBookings(editions, session.id), now) === 'Past' ? [] : session.interested))]
}

export function projectEditionSessions(data: ForumData): ForumData {
  const forums = data.forums.map(forum => ({
    ...forum,
    sessions: forum.sessions.map(session => {
      const interested = [...new Set([...session.interested, session.ownerId])]
      if (interested.length === session.interested.length && session.interested.includes(session.ownerId)) return session
      return { ...session, interested }
    }),
  }))
  const proposalsByEdition = new Map(forums.flatMap(forum => {
    const proposals = new Map(forum.sessions.map(session => [session.id, session]))
    return forum.editionIds.map(id => [id, proposals] as const)
  }))
  const events = data.events.map(event => {
    const proposals = proposalsByEdition.get(event.id)
    if (!proposals) throw new Error('Each edition must belong to a forum.')
    const sessions = event.sessionIds.map(id => {
      const session = proposals.get(id)
      if (!session) throw new Error('An edition refers to an unavailable forum proposal.')
      return session
    })
    return { ...event, sessions }
  })
  return { ...data, events, forums }
}
