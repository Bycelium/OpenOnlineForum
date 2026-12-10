import { useState } from 'react'
import { formats } from '../core/model'
import { formatDate } from '../core/time'
import { CategoryLabel } from './CategoryLabel'
import { Icon } from './Icon'
import { creditedSpeakers, label, timeRange } from './Programme'
import type { ForumPanelProps } from './props'
import './session-directory.css'

interface SessionDirectoryProps extends ForumPanelProps {
  selectSession: (id: string, target?: 'comments') => void
  chooseSlot: (id: string) => void
  submit: () => void
  identify: () => void
  programmeHref: (id: string) => string
}

export function sessionDirectoryAnchor(eventId: string, sessionId: string) {
  return `session/${encodeURIComponent(eventId)}/${encodeURIComponent(sessionId)}`
}

export function SessionDirectory({ event, profiles, actor, zone, dispatch, selectSession, chooseSlot, submit,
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
  const bookingOpen = event.phase === 'booking' || event.phase === 'extension'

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
      {visibleSessions.length > 0 && <div className="session-directory-board">
        <table className="session-directory-list" role="table" aria-label="Session topics">
          <thead role="rowgroup">
            <tr className="session-directory-columns" role="row">
              <th role="columnheader" scope="col" className="session-directory-topic-heading">Topic</th>
              <th role="columnheader" scope="col" className="session-directory-count-heading session-directory-comments-heading">
                <Icon name="comment" size={17} /><span className="forum-sr-only">Comments</span>
              </th>
              <th role="columnheader" scope="col" className="session-directory-count-heading">Interested</th>
              <th role="columnheader" scope="col" className="session-directory-programme-heading">Programme</th>
              {!live && <th role="columnheader" scope="col" className="session-directory-agenda-heading">Agenda</th>}
            </tr>
          </thead>
          <tbody role="rowgroup">
            {visibleSessions.map(({ session, speakers, slot }) => {
              const interested = Boolean(actor && session.interested.includes(actor.id))
              const room = slot && event.rooms.find(room => room.id === slot.roomId)
              const comments = session.comments.length
              const commentCount = `${comments} ${comments === 1 ? 'comment' : 'comments'}`
              const [author, ...otherSpeakers] = speakers
              return (
                <tr className="session-directory-row" key={session.id} role="row">
                  <td className="session-directory-topic" role="cell">
                    <h2><button id={sessionDirectoryAnchor(event.id, session.id)} type="button" className="forum-session-title"
                      onClick={() => selectSession(session.id)}>{session.title}</button></h2>
                    <p className="session-directory-byline">
                      <CategoryLabel category={session.format} />
                      <span>by {author}{otherSpeakers.length > 0 && ` with ${otherSpeakers.join(', ')}`}</span>
                    </p>
                  </td>
                  <td className="session-directory-count session-directory-comments" role="cell">
                    <button type="button" className="session-directory-comment-link" title={commentCount}
                      aria-label={`${commentCount} on ${session.title}`} onClick={() => selectSession(session.id, 'comments')}>
                      <Icon name="comment" size={16} />{comments}
                    </button>
                  </td>
                  <td className="session-directory-count session-directory-interests" role="cell">
                    {session.interested.length}<span className="session-directory-count-label"> interested</span>
                  </td>
                  <td className="session-directory-details" role="cell">
                    {slot ? <div className="session-directory-position">
                      <a href={programmeHref(session.id)} aria-label={`Programme position for ${session.title}, ${formatDate(slot.start, zone)} at ${timeRange(slot, zone)}`}>
                        <time dateTime={slot.start}>{formatDate(slot.start, zone)} <span>{timeRange(slot, zone)}</span></time>
                      </a>
                      {room && <span className="forum-room">{room.name}</span>}
                    </div> : <div className="session-directory-position session-directory-unplanned">
                      <span>Unplanned</span>
                      {bookingOpen && session.ownerId === actor?.id && <button type="button" className="forum-button"
                        aria-haspopup="dialog"
                        aria-label={`Choose a slot for ${session.title}`} onClick={() => chooseSlot(session.id)}>Choose a slot</button>}
                    </div>}
                  </td>
                  {!live && <td className="session-directory-agenda" role="cell"><button type="button"
                    className="forum-bookmark forum-icon-button session-directory-bookmark"
                    title={interested ? 'Remove from my agenda' : 'Add to my agenda'} aria-label={`Save to my agenda: ${session.title}`}
                    aria-pressed={interested} onClick={() => toggleInterest(session.id)}><Icon name="bookmark" size={18} /></button></td>}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>}
    </section>
  )
}
