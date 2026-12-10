import type { ForumEvent, Profile } from '../core/model'
import { formatDate } from '../core/time'
import { creditedSpeakers, RoomLabel, timeRange, timeZoneLabel } from './Programme'

export interface PosterSlotSelection {
  slotId: string
  sessionIds: string[]
  focusSessionId?: string
}

export function PosterSlot({ event, profiles, zone, selection, openSession }: {
  event: ForumEvent
  profiles: Profile[]
  zone: string
  selection: PosterSlotSelection
  openSession: (id: string) => void
}) {
  const slot = event.published.slots.find(item => item.id === selection.slotId)
  if (!slot) return <p>This poster slot is no longer published.</p>
  const room = event.rooms.find(item => item.id === slot.roomId)
  const bookedIds = new Set(event.bookings.filter(booking => booking.slotId === slot.id).map(booking => booking.sessionId))
  const posters = selection.sessionIds.flatMap(id => {
    const session = bookedIds.has(id) && event.sessions.find(item => item.id === id)
    return session ? [session] : []
  })

  return (
    <>
      <p className="forum-session-meta">
        <time dateTime={slot.start}>{formatDate(slot.start, zone)} · {timeRange(slot, zone)} · {timeZoneLabel(zone)}</time>
        <RoomLabel room={room} live={event.phase === 'live'} />
      </p>
      {posters.length
        ? <ul className="forum-proposal-list">
          {posters.map(session => <li key={session.id}>
            <button type="button" className="forum-session-title" aria-haspopup="dialog"
              data-dialog-focus={selection.focusSessionId === session.id ? '' : undefined}
              onClick={() => openSession(session.id)}>{session.title}</button>
            <div className="forum-session-meta">{creditedSpeakers(session, profiles).join(', ')}</div>
          </li>)}
        </ul>
        : <p>There are no posters to show in this slot.</p>}
    </>
  )
}
