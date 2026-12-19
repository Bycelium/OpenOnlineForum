import { useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { SessionBooking, SessionStatus } from '../claim_slot/check_booking'
import type { Session } from '../open_forum/model'
import { formatDate } from '../time'
import { CategoryLabel } from '../shared/category_label'
import { Icon } from '../shared/icon'
import { InterestButton } from './bookmark_session'
import type { InterestAction } from './bookmark_session'
import { displayTime, RoomLabel, timeRange, timeZoneLabel } from '../view_programme/view_programme'
import type { ForumPanelProps } from '../open_forum/props'
import { panelSpeakerStatus, sessionByline } from './filter_sessions'
import { editionStage } from '../plan_edition/edition_stage'
import './read_session.css'

function AnnouncePanelSpeakers({ announce }: { announce: (speakerCredits: string) => Promise<boolean> }) {
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [speakerCredits, setSpeakerCredits] = useState('')
  const hasCredits = Boolean(speakerCredits.trim())
  if (!editing) return <button type="button" className="forum-button" onClick={() => { setSpeakerCredits(''); setEditing(true) }}>Announce panel speakers</button>

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || !hasCredits) return
    setSaving(true)
    if (await announce(speakerCredits)) setEditing(false)
    setSaving(false)
  }

  return (
    <form className="forum-form" onSubmit={submit}>
      <label>Speaker names
        <input name="speakerCredits" value={speakerCredits} onChange={event => setSpeakerCredits(event.currentTarget.value)} required readOnly={saving} />
      </label>
      <div className="forum-form-actions">
        <button className="forum-button primary" disabled={saving || !hasCredits}>Publish speaker names</button>
        <button type="button" className="forum-button subtle" disabled={saving} onClick={() => setEditing(false)}>Cancel</button>
      </div>
    </form>
  )
}

export function SessionDetails({ booking, bookingEditionLabel, status, profiles, actor, zone, now, session, bookingAction, pastActions,
  previousRun, rerun, selectSession, identify, toggleInterest, postComment, onConfirmPanelSpeakers }: Pick<ForumPanelProps, 'profiles' | 'actor' | 'zone'> & {
  booking?: SessionBooking
  bookingEditionLabel?: string
  status: SessionStatus
  now: number
  session: Session
  bookingAction?: { label: string; run: () => void }
  pastActions?: { offerRerun: () => void; markMissed: () => Promise<boolean> }
  previousRun?: Session | null
  rerun?: Session | null
  selectSession: (id: string) => void
  identify: () => void
  toggleInterest: InterestAction
  postComment: (text: string) => Promise<boolean>
  onConfirmPanelSpeakers?: (speakerCredits: string) => Promise<boolean>
}) {
  const [comment, setComment] = useState('')
  const [posting, setPosting] = useState(false)
  const [markingMissed, setMarkingMissed] = useState(false)
  const commentId = useId()
  const discussionHeading = useId()
  const composer = useRef<HTMLTextAreaElement>(null)
  const slot = booking?.slot
  const event = booking?.edition
  const stage = event && editionStage(event, now)
  const room = event?.rooms.find(item => item.id === slot?.roomId)
  const profileName = (id: string) => profiles.find(profile => profile.id === id)?.name ?? id
  const speakerStatus = panelSpeakerStatus(session)
  const { author, speakerCredits } = sessionByline(session, profiles)
  const comments = [...session.comments].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
  const commentDate = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'short', year: 'numeric' })
  async function post(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!comment.trim()) return
    setPosting(true)
    if (await postComment(comment)) {
      setComment('')
      composer.current?.focus()
    }
    setPosting(false)
  }

  return (
    <div className="session-thread">
      <div className="session-thread-context">
        <div className="session-thread-schedule">
          <CategoryLabel category={session.format} />
          <span className="session-lifecycle">{booking?.booking.missed ? 'Missed booking' : status}</span>
          {bookingEditionLabel && <span>{bookingEditionLabel}</span>}
          {slot && <time dateTime={slot.start}>{formatDate(slot.start, zone)} · {timeRange(slot, zone)} · {timeZoneLabel(zone)}</time>}
          <RoomLabel room={room} showDestination={stage === 'live' || stage === 'past'} />
        </div>
        {bookingAction && <button type="button" className="session-thread-jump" onClick={bookingAction.run}>
          {bookingAction.label}
        </button>}
        {pastActions && <div className="forum-form-actions">
          <button type="button" className="forum-button" disabled={markingMissed} onClick={pastActions.offerRerun}>Offer a rerun</button>
          <button type="button" className="forum-button subtle" disabled={markingMissed} onClick={async () => {
            setMarkingMissed(true)
            try { await pastActions.markMissed() } finally { setMarkingMissed(false) }
          }}>It didn’t happen</button>
        </div>}
      </div>
      <article className="session-thread-proposal" aria-label="Original proposal">
        <header className="session-post-heading">
          <strong>{author}</strong>{session.format === 'panel' && <span>Panel organizer</span>}
        </header>
        <div className="session-proposal-content">
          {previousRun && <p className="session-proposal-note">Rerun of <button type="button" className="session-thread-jump"
            onClick={() => selectSession(previousRun.id)}>{previousRun.title}</button></p>}
          {rerun && <p className="session-proposal-note">Rerun proposal <button type="button" className="session-thread-jump"
            onClick={() => selectSession(rerun.id)}>{rerun.title}</button></p>}
          {speakerStatus && <p className="session-proposal-note">{speakerStatus}</p>}
          {speakerCredits && <p className="session-proposal-note">Speaker credits · {speakerCredits}</p>}
          <p className="session-post-text">{session.description}</p>
          {speakerStatus && actor?.id === session.ownerId && onConfirmPanelSpeakers && <AnnouncePanelSpeakers key={session.id} announce={onConfirmPanelSpeakers} />}
        </div>
        <footer className="session-proposal-actions">
          <InterestButton {...{ session, actor }} toggle={toggleInterest} />
        </footer>
      </article>
      <section className="session-thread-discussion" aria-labelledby={discussionHeading}>
        <h3 id={discussionHeading} tabIndex={-1} data-session-comments>
          <Icon name="comment" size={17} /> Comments <span>({comments.length})</span>
        </h3>
        {comments.length > 0 && <ol className="session-thread-comments">
          {comments.map(item => <li key={item.id}>
            <header className="session-comment-heading">
              <strong>{profileName(item.personId)}</strong>
              <time dateTime={item.createdAt} title={timeZoneLabel(zone)}>{commentDate.format(new Date(item.createdAt))} · {displayTime(item.createdAt, zone)}</time>
            </header>
            <p className="session-post-text">{item.text}</p>
          </li>)}
        </ol>}
        {actor ? <form className="session-thread-composer" onSubmit={post}>
          <label htmlFor={commentId}>Add a comment</label>
          <textarea data-dialog-focus ref={composer} id={commentId} rows={3} value={comment} readOnly={posting} required maxLength={2000}
            onChange={change => setComment(change.currentTarget.value)} />
          <button className="forum-button primary" disabled={posting || !comment.trim()}>Post comment</button>
        </form> : <button type="button" className="forum-button session-thread-note" onClick={identify}>Sign in to comment</button>}
      </section>
    </div>
  )
}
