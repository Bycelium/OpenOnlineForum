import type { Forum, ForumData, ForumEvent, Session } from './model.ts'

export type ConferenceData = Omit<ForumData, 'forums' | 'events'> & { events: Omit<ForumEvent, 'sessionIds'>[] }

export function forumsFromEvents(data: ConferenceData, configured: Forum[] = []): ForumData {
  const forums = data.events.map(event => {
    const known = configured.find(forum => forum.editionIds.includes(event.id))
    return {
      id: known?.id ?? `${event.id}-forum`, title: event.title, description: event.description,
      organizerIds: [...event.organizerIds], editionIds: [event.id], sessions: event.sessions,
      sessionTarget: known?.sessionTarget ?? 4,
    }
  })
  const events = data.events.map(event => ({ ...event, sessionIds: event.sessions.map(session => session.id) }))
  return { ...data, events, forums }
}

export function canEnrollInEdition(forum: Forum, edition: ForumEvent, session: Session, actorId: string | null) {
  return forum.editionIds.includes(edition.id) && edition.phase !== 'live' && session.ownerId === actorId &&
    forum.sessions.some(proposal => proposal.id === session.id) && !edition.sessionIds.includes(session.id)
}

export function canSetForumInterest(forum: Forum, events: ForumEvent[], sessionId: string) {
  const editions = events.filter(event => forum.editionIds.includes(event.id) && event.sessionIds.includes(sessionId))
  return !editions.length || editions.some(edition => edition.phase !== 'live')
}

export function waitingProposals(forum: Forum, events: ForumEvent[]) {
  const enrolled = new Set(events.filter(event => forum.editionIds.includes(event.id))
    .flatMap(event => event.sessionIds))
  return forum.sessions.filter(session => !enrolled.has(session.id))
}

export function projectEditionSessions(data: ForumData): ForumData {
  const proposalsByEdition = new Map(data.forums.flatMap(forum => {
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
  return { ...data, events }
}
