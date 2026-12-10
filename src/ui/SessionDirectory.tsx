import { useState } from 'react'
import { formats } from '../core/model'
import { formatDate } from '../core/time'
import { Icon } from './Icon'
import { creditedSpeakers, label, timeRange } from './Programme'
import type { ForumPanelProps } from './props'
import './session-directory.css'

interface SessionDirectoryProps extends ForumPanelProps {
  selectSession: (id: string) => void
  submit: () => void
  identify: () => void
  programmeHref: (id: string) => string
}

export function SessionDirectory({ event, profiles, actor, zone, dispatch, selectSession, submit,
  identify, programmeHref }: SessionDirectoryProps) {
  const [query, setQuery] = useState('')
  const [format, setFormat] = useState('all')
  const needle = query.trim().toLowerCase()
  const bookedSlots = new Map(event.bookings.map(booking => [booking.sessionId,
    event.published.slots.find(slot => slot.id === booking.slotId)]))
  const visibleSessions = [...event.sessions].reverse().map(session => ({
    session, speakers: creditedSpeakers(session, profiles), slot: bookedSlots.get(session.id),
  })).filter(({ session, speakers }) => (format === 'all' || session.format === format) &&
    [session.title, session.description, ...speakers].some(value => value.toLowerCase().includes(needle)))
  const live = event.phase === 'live'

  function toggleInterest(id: string) {
    if (actor) void dispatch({ type: 'interest', sessionId: id })
    else identify()
  }

  return (
    <section aria-label="Sessions">
      <div className="session-directory-toolbar">
        {event.sessions.length > 0 && <div className="forum-filter-fields session-directory-filters">
          <label>
            <span className="forum-sr-only">Search sessions</span>
            <input type="search" placeholder="Search sessions" value={query} onChange={change => setQuery(change.currentTarget.value)} />
          </label>
          <label>
            <span className="forum-sr-only">Filter by session format</span>
            <select value={format} onChange={change => setFormat(change.currentTarget.value)}>
              <option value="all">All formats</option>
              {formats.map(value => <option key={value} value={value}>{label(value)}</option>)}
            </select>
          </label>
        </div>}
        {live
          ? event.meetingUrl && <a className="forum-button primary" href={event.meetingUrl} target="_blank" rel="noreferrer">Join conference</a>
          : <button type="button" className="forum-button primary" onClick={submit}>Propose a session</button>}
      </div>
      {visibleSessions.length === 0 && <p className="forum-empty">{event.sessions.length ? 'No sessions match these filters.' : 'No proposals yet.'}</p>}
      {visibleSessions.length > 0 && <ul className="session-directory-list">
        {visibleSessions.map(({ session, speakers, slot }) => {
          const interested = Boolean(actor && session.interested.includes(actor.id))
          const room = slot && event.rooms.find(room => room.id === slot.roomId)
          const replies = session.comments.length
          return (
            <li className="session-directory-row" key={session.id}>
              <div className="session-directory-main">
                <h2><button type="button" className="forum-session-title" onClick={() => selectSession(session.id)}>{session.title}</button></h2>
                <div className="forum-session-meta">
                  <span>{label(session.format)}</span>
                  <span>{speakers.join(', ')}</span>
                </div>
                <p className="session-directory-preview">{session.description}</p>
              </div>
              <div className="session-directory-details">
                {slot ? <div className="session-directory-position">
                  <a href={programmeHref(session.id)} aria-label={`Programme position for ${session.title}, ${formatDate(slot.start, zone)} at ${timeRange(slot, zone)}`}>
                    <time dateTime={slot.start}>{formatDate(slot.start, zone)} · {timeRange(slot, zone)}</time>
                  </a>
                  {room && <span className="forum-room">{room.name}</span>}
                </div> : <span className="session-directory-unplanned">Unplanned</span>}
                <div className="session-directory-activity">
                  <span>{session.interested.length} interested</span>
                  <span>{replies} {replies === 1 ? 'reply' : 'replies'}</span>
                </div>
              </div>
              {!live && <button type="button" className="forum-bookmark forum-icon-button session-directory-bookmark"
                title={interested ? 'Remove from my agenda' : 'Add to my agenda'} aria-label={`Save to my agenda: ${session.title}`}
                aria-pressed={interested} onClick={() => toggleInterest(session.id)}><Icon name="bookmark" size={18} /></button>}
            </li>
          )
        })}
      </ul>}
    </section>
  )
}
