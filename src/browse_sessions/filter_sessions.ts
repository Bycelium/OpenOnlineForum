import type { DeferredPanelSpeakerStatus, Format, Profile, Session } from '../open_forum/model.ts'

export type SessionSort = 'newest' | 'interest'
export type SessionScope = 'all' | 'mine' | 'interested'

export const panelSpeakerLabels: Record<DeferredPanelSpeakerStatus, string> = {
  undecided: 'Speakers to be confirmed',
  later: 'Speakers announced later',
}

export function panelSpeakerStatus(session: Session) {
  return session.format === 'panel' && session.panelSpeakers ? panelSpeakerLabels[session.panelSpeakers] : undefined
}

export function sessionByline(session: Session, profiles: Profile[]) {
  return {
    author: profiles.find(profile => profile.id === session.ownerId)?.name ?? session.ownerId,
    speakerCredits: panelSpeakerStatus(session) ? '' : session.speakerCredits,
  }
}

export function matchesSession(session: Session, { author, speakerCredits }: ReturnType<typeof sessionByline>, query: string, format: Format | 'all') {
  return (format === 'all' || session.format === format) &&
    [session.title, session.description, author, speakerCredits].some(value => value.toLowerCase().includes(query))
}

export function sessionRows(sessions: Session[], profiles: Profile[], options: {
  query: string
  format: Format | 'all'
  sort: SessionSort
  scope: SessionScope
  actorId?: string
}) {
  const { query, format, scope, sort, actorId } = options
  const needle = query.trim().toLowerCase()
  // New proposals are appended to the forum. A stable sort preserves this order on ties.
  const rows = sessions.toReversed().filter(session => !actorId || scope === 'all' ||
    (scope === 'mine' ? session.ownerId === actorId : session.interested.includes(actorId)))
    .map(session => ({ session, byline: sessionByline(session, profiles) }))
    .filter(({ session, byline }) => matchesSession(session, byline, needle, format))
  return sort === 'interest' ? rows.sort((a, b) => b.session.interested.length - a.session.interested.length) : rows
}
