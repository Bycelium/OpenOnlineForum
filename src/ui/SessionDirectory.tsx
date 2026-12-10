import { useState } from 'react'
import { bookingProblem } from '../core/actions'
import { formats } from '../core/model'
import type { Forum, ForumEvent } from '../core/model'
import { canEnrollInEdition, canSetForumInterest } from '../core/forumPlanning'
import { formatDate } from '../core/time'
import { CategoryLabel } from './CategoryLabel'
import { Icon } from './Icon'
import { creditedSpeakers, label, timeRange } from './Programme'
import type { ForumPanelProps } from './props'
import './session-directory.css'

interface SessionDirectoryProps extends Pick<ForumPanelProps, 'profiles' | 'actor' | 'zone'> {
  forum: Forum
  editions: ForumEvent[]
  selectedEdition: ForumEvent | null
  selectSession: (id: string, target?: 'comments') => void
  chooseSlot: (editionId: string, sessionId: string) => void
  manageBooking: (editionId: string, sessionId: string) => void
  enroll: (editionId: string, sessionId: string) => void
  submit: () => void
  toggleInterest: (id: string) => void
  programmeHref: (editionId: string, sessionId: string) => string
}

export function sessionDirectoryAnchor(forumId: string, sessionId: string) {
  return `session/${encodeURIComponent(forumId)}/${encodeURIComponent(sessionId)}`
}

export function SessionDirectory({ forum, editions, selectedEdition, profiles, actor, zone, selectSession, chooseSlot, manageBooking, enroll,
  submit, toggleInterest, programmeHref }: SessionDirectoryProps) {
  const [query, setQuery] = useState('')
  const [format, setFormat] = useState('all')
  const needle = query.trim().toLowerCase()
  const visibleSessions = forum.sessions.toReversed().map(session => {
    const enrolled = editions.filter(edition => edition.sessions.some(proposal => proposal.id === session.id))
    return { session, enrolled, speakers: creditedSpeakers(session, profiles) }
  }).filter(({ session, speakers }) => (format === 'all' || session.format === format) &&
    [session.title, session.description, ...speakers].some(value => value.toLowerCase().includes(needle)))

  return (
    <section aria-label="Sessions">
      <div className="session-directory-toolbar">
        {forum.sessions.length > 0 && <div className="forum-filter-fields session-directory-filters">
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
        <button type="button" className="forum-button primary" onClick={submit}>Propose a session</button>
      </div>
      {visibleSessions.length === 0 && <p className="forum-empty">{forum.sessions.length ? 'No sessions match these filters.' : 'No proposals yet.'}</p>}
      {visibleSessions.length > 0 && <div className="session-directory-board">
        <table className="session-directory-list" role="table" aria-label="Session topics">
          <thead role="rowgroup">
            <tr className="session-directory-columns" role="row">
              <th role="columnheader" scope="col" className="session-directory-topic-heading">Topic</th>
              <th role="columnheader" scope="col" className="session-directory-count-heading session-directory-comments-heading">
                <Icon name="comment" size={17} /><span className="forum-sr-only">Comments</span>
              </th>
              <th role="columnheader" scope="col" className="session-directory-count-heading">Interested</th>
              <th role="columnheader" scope="col" className="session-directory-programme-heading">Edition</th>
              <th role="columnheader" scope="col" className="session-directory-agenda-heading">Agenda</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {visibleSessions.map(({ session, enrolled, speakers }) => {
              const interested = Boolean(actor && session.interested.includes(actor.id))
              const canSetInterest = canSetForumInterest(forum, editions, session.id)
              const canEnroll = selectedEdition && canEnrollInEdition(forum, selectedEdition, session, actor?.id ?? null)
              const comments = session.comments.length
              const commentCount = `${comments} ${comments === 1 ? 'comment' : 'comments'}`
              const [author, ...otherSpeakers] = speakers
              return (
                <tr className="session-directory-row" key={session.id} role="row">
                  <td className="session-directory-topic" role="cell">
                    <h2><button id={sessionDirectoryAnchor(forum.id, session.id)} type="button" className="forum-session-title"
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
                    {enrolled.length === 0 && <span className="session-directory-unplanned">Waiting for an edition</span>}
                    {enrolled.map(edition => {
                      const booking = edition.bookings.find(item => item.sessionId === session.id)
                      const slot = edition.published.slots.find(item => item.id === booking?.slotId)
                      const room = slot && edition.rooms.find(item => item.id === slot.roomId)
                      const canBook = session.ownerId === actor?.id && (edition.phase === 'booking' || edition.phase === 'extension')
                      const canChooseSlot = canBook && edition.published.slots.some(item => item.format === session.format &&
                        !bookingProblem(edition, actor.id, session.id, item.id))
                      return (
                        <div className="session-directory-position" key={edition.id}>
                          {slot ? <>
                            <a href={programmeHref(edition.id, session.id)} aria-label={`Programme position for ${session.title} in ${edition.title}, ${formatDate(slot.start, zone)} at ${timeRange(slot, zone)}`}>
                              <time dateTime={slot.start}>{formatDate(slot.start, zone)} <span>{timeRange(slot, zone)}</span></time>
                            </a>
                            <span className="forum-room">{edition.title}{room && ` · ${room.name}`}</span>
                          </> : <span className="session-directory-unplanned">{edition.title} · Unplanned</span>}
                          {canBook && slot && enrolled.length > 1 && <button type="button" className="session-directory-edition-action"
                            aria-haspopup="dialog" aria-label={`Manage booking for ${session.title} in ${edition.title}`}
                            onClick={() => manageBooking(edition.id, session.id)}>Manage booking</button>}
                          {!slot && canChooseSlot && <button type="button" className="forum-button"
                            aria-haspopup="dialog" aria-label={`Choose a slot for ${session.title} in ${edition.title}`}
                            onClick={() => chooseSlot(edition.id, session.id)}>Choose a slot</button>}
                        </div>
                      )
                    })}
                    {canEnroll && <button type="button" className="session-directory-edition-action" aria-haspopup="dialog"
                      aria-label={`Add ${session.title} to ${selectedEdition.title}`} onClick={() => enroll(selectedEdition.id, session.id)}>Add to {selectedEdition.title}</button>}
                  </td>
                  <td className="session-directory-agenda" role="cell"><button type="button"
                    className="forum-bookmark forum-icon-button session-directory-bookmark"
                    title={interested ? 'Remove from my agenda' : 'Add to my agenda'} aria-label={`Save to my agenda: ${session.title}`}
                    aria-pressed={interested} disabled={!canSetInterest} onClick={() => toggleInterest(session.id)}><Icon name="bookmark" size={18} /></button></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>}
    </section>
  )
}
