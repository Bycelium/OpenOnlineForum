import type { ForumEvent } from './model'
import type { Profile } from '../open_forum/model'
import { formatDate } from '../time'
import { Icon } from '../shared/icon'
import { InterestButton } from '../browse_sessions/bookmark_session'
import type { InterestAction } from '../browse_sessions/bookmark_session'
import { BookingSwap, RoomLabel, timeRange, timeZoneLabel } from './view_programme'
import { editionStage, isBookingOpen } from '../plan_edition/edition_stage'
import { sessionByline } from '../browse_sessions/filter_sessions'

export interface PosterSlotSelection {
  slotId: string
  sessionIds: string[]
  focusSessionId?: string
}

export function PosterSlot({ event, profiles, actor, zone, now, selection, openSession, toggleInterest, setSwap, manageBooking }: {
  event: ForumEvent
  profiles: Profile[]
  actor: Profile | null
  zone: string
  now: number
  selection: PosterSlotSelection
  openSession: (id: string, focus?: 'comments') => void
  toggleInterest: InterestAction
  setSwap: (sessionId: string, slotId: string, open: boolean) => Promise<boolean>
  manageBooking: (id: string) => void
}) {
  const slot = event.published.slots.find(item => item.id === selection.slotId)
  if (!slot) return <p>This poster slot is no longer published.</p>
  const room = event.rooms.find(item => item.id === slot.roomId)
  const bookings = new Map(event.bookings.filter(booking => booking.slotId === slot.id).map(booking => [booking.sessionId, booking]))
  const posters = selection.sessionIds.flatMap(id => {
    const booking = bookings.get(id)
    const session = event.sessions.find(item => item.id === id)
    return session && booking ? [{ session, booking }] : []
  })
  const bookable = isBookingOpen(event, now) && Date.parse(slot.end) > now
  const stage = editionStage(event, now)

  return (
    <>
      <p className="forum-session-meta">
        <time dateTime={slot.start}>{formatDate(slot.start, zone)} · {timeRange(slot, zone)} · {timeZoneLabel(zone)}</time>
        <RoomLabel room={room} showDestination={stage === 'live' || stage === 'past'} />
      </p>
      {posters.length
        ? <ul className="forum-proposal-list">
          {posters.map(({ session, booking }) => {
            const { author, speakerCredits } = sessionByline(session, profiles)
            return (
              <li key={session.id}>
                <button type="button" className="forum-session-title" aria-haspopup="dialog"
                  data-dialog-focus={selection.focusSessionId === session.id ? '' : undefined}
                  onClick={() => openSession(session.id)}>{session.title}</button>
                <div className="forum-session-meta">{author}{speakerCredits && ` · ${speakerCredits}`}</div>
                {booking.missed ? <span className="session-missed-booking">Missed booking</span>
                  : Date.parse(slot.end) <= now && <span className="session-lifecycle">Past</span>}
                <div className="forum-booked-actions">
                  <InterestButton {...{ session, actor }} toggle={toggleInterest} />
                  {bookable && !booking.missed && <BookingSwap {...{ booking, session, actor, setSwap }} discuss={() => openSession(session.id, 'comments')} />}
                  {bookable && !booking.missed && actor?.id === session.ownerId && <button type="button" className="forum-booking-icon" aria-label={`Manage booking · ${session.title}`}
                    title="Manage booking" onClick={() => manageBooking(session.id)}><Icon name="calendar" size={16} /></button>}
                </div>
              </li>
            )
          })}
        </ul>
        : <p>There are no posters to show in this slot.</p>}
    </>
  )
}
