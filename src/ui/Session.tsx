import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { audienceForSlot, bookingProblem } from '../core/actions'
import { formats } from '../core/model'
import type { Format, Profile, Session } from '../core/model'
import { formatDate } from '../core/time'
import { Icon } from './Icon'
import { creditedSpeakers, displayTime, label, RoomLabel, timeRange } from './Programme'
import type { ForumPanelProps } from './props'

export function Modal({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} className="forum-modal" aria-labelledby={heading} onCancel={event => {
      event.preventDefault()
      close()
    }}>
      <header className="forum-modal-head">
        <h2 id={heading}>{title}</h2>
        <button className="forum-icon-button" aria-label="Close dialog" type="button" onClick={close}><Icon name="close" /></button>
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

export function SessionForm({ profiles, actor, dispatch, close }: Pick<ForumPanelProps, 'profiles' | 'dispatch'> & {
  actor: Profile
  close: () => void
}) {
  const [saving, setSaving] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = new FormData(event.currentTarget)
    setSaving(true)
    if (await dispatch({
      type: 'submit',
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
        <button className="forum-button primary" disabled={saving}>Submit proposal <Icon name="arrow" size={15} /></button>
        <button type="button" className="forum-button subtle" onClick={close}>Cancel</button>
      </div>
    </form>
  )
}

function BookingOptions({ event, actor, zone, dispatch, session }: Pick<ForumPanelProps, 'event' | 'actor' | 'zone' | 'dispatch'> & {
  session: Session
}) {
  const [pendingSlot, setPendingSlot] = useState<string | null>(null)
  const activeBooking = event.bookings.find(booking => booking.sessionId === session.id)
  const compatible = event.published.slots
    .filter(slot => slot.format === session.format)
    .sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
  if (actor?.id !== session.ownerId || (event.phase !== 'booking' && event.phase !== 'extension')) return null

  async function book(slotId: string) {
    setPendingSlot(slotId)
    await dispatch({ type: 'book', sessionId: session.id, slotId })
    setPendingSlot(null)
  }

  async function release() {
    setPendingSlot('release')
    await dispatch({ type: 'release', sessionId: session.id })
    setPendingSlot(null)
  }

  return (
    <section className="forum-modal-section">
      <h3>{activeBooking ? 'Manage booking' : 'Book a slot'}</h3>
      <p>Audience estimates use the availability and agendas of people who saved this session.</p>
      {compatible.length > 0 ? (
        <ul className="forum-availability-list">{compatible.map(slot => {
          const active = activeBooking?.slotId === slot.id
          const room = event.rooms.find(item => item.id === slot.roomId)
          const problem = bookingProblem(event, actor?.id ?? null, session.id, slot.id)
          const metrics = audienceForSlot(event, session.id, slot.id)
          return (
            <li key={slot.id} className="forum-slot-card">
              <div>
                <strong>{formatDate(slot.start, zone)} · {timeRange(slot, zone)}</strong>
                <small>{room?.name}{active && ' · Current booking'}</small>
                <dl className="forum-slot-metrics">
                  <div><dt>Fully available</dt><dd>{metrics.full}</dd></div>
                  <div><dt>Partially available</dt><dd>{metrics.partial}</dd></div>
                  <div><dt>Unavailable</dt><dd>{metrics.unavailable}</dd></div>
                  <div><dt>Unknown</dt><dd>{metrics.unknown}</dd></div>
                  <div><dt>{metrics.clashing === 1 ? 'Agenda clash' : 'Agenda clashes'}</dt><dd>{metrics.clashing}</dd></div>
                </dl>
                {metrics.conflicts.length > 0 && <small>Clashes with {metrics.conflicts.map(conflict => `${conflict.title} (${conflict.count})`).join(', ')}</small>}
                {problem && !active && <small>{problem}</small>}
              </div>
              {active
                ? <button type="button" className="forum-button" disabled={pendingSlot !== null} onClick={() => void release()}>Release slot</button>
                : <button type="button" className="forum-button" disabled={Boolean(problem) || pendingSlot !== null} onClick={() => void book(slot.id)}>
                  {activeBooking ? 'Move here' : 'Claim slot'}
                </button>}
            </li>
          )
        })}</ul>
      ) : <p>There are no published {session.format} slots.</p>}
    </section>
  )
}

export function SessionDetails({ event, profiles, actor, zone, dispatch, session, identify }: ForumPanelProps & {
  session: Session
  identify: () => void
}) {
  const [comment, setComment] = useState('')
  const [posting, setPosting] = useState(false)
  const booking = event.bookings.find(item => item.sessionId === session.id)
  const slot = event.published.slots.find(item => item.id === booking?.slotId)
  const room = event.rooms.find(item => item.id === slot?.roomId)
  const speakers = creditedSpeakers(session, profiles)
  const interested = Boolean(actor && session.interested.includes(actor.id))
  async function post(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!comment.trim()) return
    setPosting(true)
    if (await dispatch({ type: 'comment', sessionId: session.id, text: comment })) setComment('')
    setPosting(false)
  }

  return (
    <>
      <div className="forum-session-overview">
        <span className={`forum-format ${session.format}`}>{label(session.format)}</span>
        {slot
          ? <p>{formatDate(slot.start, zone)} · {timeRange(slot, zone)}</p>
          : <p>Unscheduled</p>}
        <RoomLabel room={room} live={event.phase === 'live'} />
      </div>
      {speakers.length > 0 && <p className="forum-speaker-names">{speakers.join(', ')}</p>}
      <p className="forum-description">{session.description}</p>
      <div className="forum-session-overview">
        {event.phase !== 'live' ? <button type="button" className="forum-button" aria-pressed={interested} onClick={() => {
          if (actor) void dispatch({ type: 'interest', sessionId: session.id })
          else identify()
        }}><Icon name="bookmark" size={16} />{interested ? 'Saved to my agenda' : 'Add to my agenda'}</button> : interested && <p>Saved to my agenda</p>}
        <p>{session.interested.length} interested</p>
      </div>
      <BookingOptions {...{ event, actor, zone, dispatch, session }} />
      <section className="forum-modal-section">
        <h3>Discussion</h3>
        {session.comments.length > 0 ? <ul className="forum-comment-list">
          {session.comments.map(item => <li key={item.id}>
            <strong>{profiles.find(profile => profile.id === item.personId)?.name ?? item.personId}</strong>
            <time dateTime={item.createdAt}>{formatDate(item.createdAt, zone)} · {displayTime(item.createdAt, zone)}</time>
            <p>{item.text}</p>
          </li>)}
        </ul> : <p>No comments yet.</p>}
        {actor ? <form className="forum-comment-form" onSubmit={post}>
          <label className="forum-sr-only" htmlFor="forum-discussion">Your comment</label>
          <textarea id="forum-discussion" placeholder="Add a comment" rows={2} value={comment} required maxLength={2000} onChange={change => setComment(change.currentTarget.value)} />
          <button className="forum-button" disabled={posting || !comment.trim()}>Post comment</button>
        </form> : <p>Choose a profile to join the discussion.</p>}
      </section>
    </>
  )
}
