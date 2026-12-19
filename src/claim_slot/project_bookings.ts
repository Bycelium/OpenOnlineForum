import type { ForumData } from '../open_forum/data.ts'
import type { Forum } from '../open_forum/model.ts'
import type { ForumEvent } from '../view_programme/model.ts'

export function projectBookings(data: ForumData, forum: Forum, event: ForumEvent, updated: ForumEvent,
  claimedSessionId?: string): ForumData {
  const bookedIds = new Set(updated.bookings.map(booking => booking.sessionId))
  const sessions = forum.sessions.filter(session => bookedIds.has(session.id))
  const next = { ...updated, sessions, sessionIds: sessions.map(session => session.id) }
  return { ...data, events: data.events.map(item => {
    const edition = item === event ? next : item
    if (claimedSessionId === undefined || !forum.editionIds.includes(edition.id) ||
      !edition.slotRequests?.some(request => request.sessionId === claimedSessionId)) return edition
    return { ...edition, slotRequests: edition.slotRequests.filter(request => request.sessionId !== claimedSessionId) }
  }) }
}
