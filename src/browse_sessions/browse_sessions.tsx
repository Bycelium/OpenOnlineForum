import { useId, useState } from 'react'
import { sessionBookings, sessionStatus } from '../claim_slot/check_booking'
import { formats } from '../open_forum/model'
import type { Format, Forum } from '../open_forum/model'
import type { ForumEvent } from '../view_programme/model'
import { formatDate } from '../time'
import { CategoryLabel } from '../shared/category_label'
import { Icon } from '../shared/icon'
import { InterestButton } from './bookmark_session'
import type { InterestAction } from './bookmark_session'
import { label, timeRange } from '../view_programme/view_programme'
import type { ForumPanelProps } from '../open_forum/props'
import { panelSpeakerStatus, sessionRows } from './filter_sessions'
import type { SessionScope, SessionSort } from './filter_sessions'
import { isBookingOpen } from '../plan_edition/edition_stage'
import { editionLabel } from '../plan_edition/label_edition'
import './browse_sessions.css'

interface SessionDirectoryProps extends Pick<ForumPanelProps, 'profiles' | 'actor' | 'zone'> {
  forum: Forum
  editions: ForumEvent[]
  selectedEdition: ForumEvent | null
  now: number
  selectSession: (id: string, target?: 'comments') => void
  chooseSlot: (editionId: string, sessionId: string) => void
  submit: () => void
  toggleInterest: InterestAction
  programmeHref: (editionId: string, sessionId: string, slotId: string) => string
}

export function sessionDirectoryAnchor(forumId: string, sessionId: string) {
  return `session/${encodeURIComponent(forumId)}/${encodeURIComponent(sessionId)}`
}

export function SessionDirectory({ forum, editions, selectedEdition, now, profiles, actor, zone, selectSession, chooseSlot,
  submit, toggleInterest, programmeHref }: SessionDirectoryProps) {
  const [query, setQuery] = useState('')
  const [format, setFormat] = useState<Format | 'all'>('all')
  const [sort, setSort] = useState<SessionSort>('newest')
  const [scope, setScope] = useState<SessionScope>('all')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const filtersId = useId()
  const activeFilters = [query.trim() !== '', format !== 'all', sort !== 'newest', Boolean(actor && scope !== 'all')]
    .filter(Boolean).length
  const visibleSessions = sessionRows(forum.sessions, profiles, { query, format, sort, scope, actorId: actor?.id })

  return (
    <section aria-label="Sessions">
      <div className="session-directory-toolbar">
        <button type="button" className="forum-button primary" onClick={submit}>Propose a session</button>
        {forum.sessions.length > 0 && <button type="button" className="session-directory-filter-toggle"
          aria-expanded={filtersOpen} aria-controls={filtersId} onClick={() => setFiltersOpen(open => !open)}>
          Search &amp; filter{activeFilters > 0 && ` · ${activeFilters} active`}
        </button>}
      </div>
      {forum.sessions.length > 0 && <div id={filtersId} hidden={!filtersOpen}>
        <div className="forum-filter-fields session-directory-filters">
          <label>
            <span className="forum-sr-only">Search sessions</span>
            <input type="search" placeholder="Search sessions" value={query} onChange={change => setQuery(change.currentTarget.value)} />
          </label>
          <label>
            <span className="forum-sr-only">Filter by session format</span>
            <select value={format} onChange={change => setFormat(change.currentTarget.value as Format | 'all')}>
              <option value="all">All formats</option>
              {formats.map(value => <option key={value} value={value}>{label(value)}</option>)}
            </select>
          </label>
          <label>
            <span className="forum-sr-only">Sort sessions</span>
            <select value={sort} onChange={change => setSort(change.currentTarget.value as SessionSort)}>
              <option value="newest">Newest first</option>
              <option value="interest">Most interested</option>
            </select>
          </label>
          {actor && <label>
            <span className="forum-sr-only">Filter by your activity</span>
            <select value={scope} onChange={change => setScope(change.currentTarget.value as SessionScope)}>
              <option value="all">All proposals</option>
              <option value="mine">My proposals</option>
              <option value="interested">Interested</option>
            </select>
          </label>}
        </div>
      </div>}
      {visibleSessions.length === 0 && <p className="forum-empty">{forum.sessions.length ? 'No sessions match these filters.' : 'No proposals yet.'}</p>}
      {visibleSessions.length > 0 && <div className="session-directory-board">
        <table className="session-directory-list" role="table" aria-label="Session topics">
          <thead role="rowgroup">
            <tr className="session-directory-columns" role="row">
              <th role="columnheader" scope="col" className="session-directory-topic-heading">Topic</th>
              <th role="columnheader" scope="col" className="session-directory-count-heading session-directory-comments-heading">
                <Icon name="comment" size={17} /><span className="forum-sr-only">Comments</span>
              </th>
              <th role="columnheader" scope="col" className="session-directory-interest-heading">Interest</th>
              <th role="columnheader" scope="col" className="session-directory-programme-heading">Programme</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {visibleSessions.map(({ session, byline: { author, speakerCredits } }) => {
              const bookings = sessionBookings(editions, session.id)
              const status = sessionStatus(bookings, now)
              const owned = actor?.id === session.ownerId
              const canChooseSlot = owned && status === 'Unplanned' && selectedEdition && isBookingOpen(selectedEdition, now) &&
                selectedEdition.published.slots.some(slot => slot.format === session.format && Date.parse(slot.end) > now)
              const comments = session.comments.length
              const commentCount = `${comments} ${comments === 1 ? 'comment' : 'comments'}`
              const speakerStatus = panelSpeakerStatus(session)
              return (
                <tr className="session-directory-row" key={session.id} role="row">
                  <td className="session-directory-topic" role="cell">
                    <h2><button id={sessionDirectoryAnchor(forum.id, session.id)} type="button" className="forum-session-title"
                      onClick={() => selectSession(session.id)}>{session.title}</button></h2>
                    <p className="session-directory-byline">
                      <CategoryLabel category={session.format} />
                      <span>{session.format === 'panel' ? 'Organized by' : 'by'} {author}{speakerCredits && ` with ${speakerCredits}`}{speakerStatus && ` · ${speakerStatus}`}</span>
                    </p>
                  </td>
                  <td className="session-directory-count session-directory-comments" role="cell">
                    <button type="button" className="session-directory-comment-link" title={commentCount}
                      aria-label={`${commentCount} on ${session.title}`} onClick={() => selectSession(session.id, 'comments')}>
                      <Icon name="comment" size={16} />{comments}
                    </button>
                  </td>
                  <td className="session-directory-count session-directory-interests" role="cell">
                    <InterestButton {...{ session, actor }} toggle={toggleInterest} />
                  </td>
                  <td className="session-directory-details" role="cell">
                    <span className="session-lifecycle">{status}</span>
                    {bookings.map(({ edition, slot, booking }) => {
                      const room = edition.rooms.find(item => item.id === slot.roomId)
                      const label = editionLabel(edition, editions)
                      return (
                        <div className="session-directory-position" key={`${edition.id}/${slot.id}`}>
                          {booking.missed && <span className="session-missed-booking">Missed booking</span>}
                          <a href={programmeHref(edition.id, session.id, slot.id)} aria-label={`Programme position for ${session.title} in ${label}, ${formatDate(slot.start, zone)} at ${timeRange(slot, zone)}`}>
                            <time dateTime={slot.start}>{formatDate(slot.start, zone)} <span>{timeRange(slot, zone)}</span></time>
                          </a>
                          <span className="forum-room">{editions.length > 1 ? [label, room?.name].filter(Boolean).join(' · ') : room?.name}</span>
                          {owned && !booking.missed && Date.parse(slot.end) > now && isBookingOpen(edition, now) && <button type="button" className="session-directory-edition-action"
                            aria-label={`Manage booking for ${session.title} in ${label}`}
                            onClick={() => chooseSlot(edition.id, session.id)}>Manage booking</button>}
                        </div>
                      )
                    })}
                    {canChooseSlot && <button type="button" className="session-directory-edition-action"
                      aria-label={`Choose a slot for ${session.title} in ${editionLabel(selectedEdition, editions)}`}
                      onClick={() => chooseSlot(selectedEdition.id, session.id)}>Choose a slot</button>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>}
    </section>
  )
}
