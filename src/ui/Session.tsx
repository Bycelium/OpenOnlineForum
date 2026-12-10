import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { bookingProblem } from '../core/actions'
import { formats } from '../core/model'
import type { Availability, Format, ForumEvent, Profile, Session, SessionProposal } from '../core/model'
import { formatDate } from '../core/time'
import { CategoryLabel } from './CategoryLabel'
import { Icon } from './Icon'
import { displayTime, label, RoomLabel, timeRange, timeZoneLabel } from './Programme'
import type { ForumPanelProps } from './props'
import { BookingOptions } from './SlotBooking'
import './session-thread.css'

export function Modal({ title, close, children, sessionFocus }: {
  title: string
  close: () => void
  children: ReactNode
  sessionFocus?: 'title' | 'comments'
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    if (sessionFocus === 'comments') {
      const comments = dialog?.querySelector<HTMLElement>('[data-session-comments]')
      comments?.focus({ preventScroll: true })
      comments?.scrollIntoView({ block: 'start' })
    } else {
      dialog?.querySelector<HTMLElement>('[data-dialog-focus]')?.focus()
    }
  }, [sessionFocus])

  function dismiss() {
    ref.current?.close()
    close()
  }

  return (
    <dialog ref={ref} className={sessionFocus ? 'forum-modal session-modal' : 'forum-modal'} aria-labelledby={heading} onCancel={event => {
      event.preventDefault()
      dismiss()
    }}>
      <header className="forum-modal-head">
        <h2 id={heading}>{title}</h2>
        <button className="forum-icon-button" aria-label="Close dialog" type="button" onClick={dismiss}><Icon name="close" /></button>
      </header>
      {children}
    </dialog>
  )
}

export function ProfileForm({ create, close }: { create: (name: string, handle: string) => Promise<boolean>; close: () => void }) {
  const [saving, setSaving] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    setSaving(true)
    if (await create(String(values.get('name')), String(values.get('handle')))) close()
    else setSaving(false)
  }
  return (
    <form className="forum-form" onSubmit={submit}>
      <p>Your identity will be available in this browser.</p>
      <label>Display name <input name="name" required maxLength={80} autoComplete="name" /></label>
      <label>Handle <input name="handle" required maxLength={253} autoComplete="username" spellCheck={false} placeholder="e.g. mira.example.org" /></label>
      <button className="forum-button primary" disabled={saving}>Create identity</button>
    </form>
  )
}

export function SessionForm({ profiles, actor, submitProposal, close }: Pick<ForumPanelProps, 'profiles'> & {
  actor: Profile
  submitProposal: (proposal: SessionProposal) => Promise<boolean>
  close: () => void
}) {
  const [saving, setSaving] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    setSaving(true)
    if (await submitProposal({
      title: String(values.get('title')),
      description: String(values.get('description')),
      format: String(values.get('format')) as Format,
      speakers: values.getAll('speakers').map(String),
    })) close()
    else setSaving(false)
  }
  return (
    <form className="forum-form" onSubmit={submit}>
      <label>Session title <input name="title" required maxLength={160} /></label>
      <label>Format <select name="format">{formats.map(format => <option value={format} key={format}>{label(format)}</option>)}</select></label>
      <label>Abstract <textarea name="description" rows={4} required maxLength={4000} /></label>
      <p>Presenting as {actor.name}</p>
      <fieldset>
        <legend>Additional credited speakers</legend>
        <div className="forum-speakers">{profiles.filter(profile => profile.id !== actor.id).map(profile => <label key={profile.id}>
          <input type="checkbox" name="speakers" value={profile.id} /> {profile.name}
        </label>)}</div>
      </fieldset>
      <div className="forum-form-actions">
        <button className="forum-button primary" disabled={saving}>Submit proposal</button>
        <button type="button" className="forum-button subtle" onClick={close}>Cancel</button>
      </div>
    </form>
  )
}

export function SessionDetails({ event, profiles, availability, actor, zone, dispatch, session, canSetInterest, toggleInterest, postComment }: Omit<ForumPanelProps, 'event'> & {
  event: ForumEvent | null
  availability: Availability[]
  session: Session
  canSetInterest: boolean
  toggleInterest: () => void
  postComment: (text: string) => Promise<boolean>
}) {
  const [comment, setComment] = useState('')
  const [posting, setPosting] = useState(false)
  const commentId = useId()
  const discussionHeading = useId()
  const bookingHeading = useId()
  const composer = useRef<HTMLTextAreaElement>(null)
  const booking = event?.bookings.find(item => item.sessionId === session.id)
  const slot = event?.published.slots.find(item => item.id === booking?.slotId)
  const room = event?.rooms.find(item => item.id === slot?.roomId)
  const profileName = (id: string) => profiles.find(profile => profile.id === id)?.name ?? id
  const coPresenters = [...new Set(session.speakers.filter(id => id !== session.ownerId))].map(profileName)
  const comments = [...session.comments].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))
  const commentDate = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'short', year: 'numeric' })
  const canManageBooking = event && actor?.id === session.ownerId && (event.phase === 'booking' || event.phase === 'extension') &&
    (booking || event.published.slots.some(slot => slot.format === session.format && !bookingProblem(event, actor.id, session.id, slot.id)))
  const interested = Boolean(actor && session.interested.includes(actor.id))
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
          {event && <span>{event.title}</span>}
          {slot
            ? <time dateTime={slot.start}>{formatDate(slot.start, zone)} · {timeRange(slot, zone)} · {timeZoneLabel(zone)}</time>
            : <span>{event ? 'Unplanned' : 'Waiting for an edition'}</span>}
          <RoomLabel room={room} live={event?.phase === 'live'} />
        </div>
        {canManageBooking && <button type="button" className="session-thread-jump"
          onClick={() => document.getElementById(bookingHeading)?.focus()}>Booking options</button>}
      </div>
      <article className="session-thread-proposal" aria-label="Original proposal">
        <header className="session-post-heading">
          <strong>{profileName(session.ownerId)}</strong>
        </header>
        <div className="session-proposal-content">
          {coPresenters.length > 0 && <p className="session-co-presenters">
            {coPresenters.length === 1 ? 'Co-presenter' : 'Co-presenters'} · {coPresenters.join(', ')}
          </p>}
          <p className="session-post-text">{session.description}</p>
        </div>
        <footer className="session-proposal-actions">
          {canSetInterest ? <button type="button" className="forum-button" aria-pressed={interested} onClick={toggleInterest}>
            {interested ? 'Saved to my agenda' : 'Add to my agenda'}</button> : interested && <span>Saved to my agenda</span>}
          <span>{session.interested.length} interested</span>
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
          <textarea ref={composer} id={commentId} rows={3} value={comment} readOnly={posting} required maxLength={2000}
            onChange={change => setComment(change.currentTarget.value)} />
          <button className="forum-button primary" disabled={posting || !comment.trim()}>Post comment</button>
        </form> : <p className="session-thread-note">Choose a profile to join the discussion.</p>}
      </section>
      {event && canManageBooking && <BookingOptions {...{ event, availability, actor, zone, dispatch, session }} heading={bookingHeading} />}
    </div>
  )
}
