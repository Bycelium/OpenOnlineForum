import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { audienceForSlot, bookingProblem } from './check_booking'
import { activeBooking } from './check_booking'
import type { Availability, AvailabilityStatus } from '../share_availability/model'
import type { ForumEvent, Slot } from '../view_programme/model'
import type { Session } from '../open_forum/model'
import { CategoryLabel } from '../shared/category_label'
import { Icon } from '../shared/icon'
import { timeZoneLabel } from '../view_programme/view_programme'
import { isBookingOpen } from '../plan_edition/edition_stage'
import { intervalLabel } from '../share_availability/measure_availability'

export interface BookingReview {
  action: 'book' | 'release'
  sessionId: string
  slotId: string
  currentSlotId: string | null
}

export function bookingReviewProblem(event: ForumEvent, actorId: string | null, review: BookingReview,
  now = Date.now(), editions = [event]) {
  if (!isBookingOpen(event, now)) return 'Booking is closed.'
  const session = event.sessions.find(item => item.id === review.sessionId)
  if (!session || session.ownerId !== actorId) return 'Only the proposal owner can change this booking.'
  if (!event.published.slots.some(slot => slot.id === review.slotId)) return 'This slot is no longer published.'
  const currentSlotId = activeBooking(event, review.sessionId, now)?.slotId ?? null
  if (currentSlotId !== review.currentSlotId) return 'This booking changed. Return to the programme to review the current booking.'
  return review.action === 'book' ? bookingProblem(event, actorId, review.sessionId, review.slotId, now, editions) : null
}

function BookingTime({ slot, event, zone }: { slot: Slot; event: ForumEvent; zone: string }) {
  const room = event.rooms.find(item => item.id === slot.roomId)
  return <div className="booking-review-time">
    <time dateTime={slot.start}>{intervalLabel(slot, zone, 'full')}</time>
    <span>{timeZoneLabel(zone)}{room && <> · <strong>{room.name}</strong></>}</span>
  </div>
}

const availabilityCopy: Record<AvailabilityStatus, { title: string; message: string }> = {
  unavailable: { title: 'Is your availability outdated?', message: 'You’re marked not available during this slot.' },
  maybe: { title: 'Are you available for this slot?', message: 'You marked this time as Maybe.' },
  unknown: { title: 'Confirm your availability', message: 'You haven’t shared availability for this whole slot.' },
  available: { title: 'Availability confirmed', message: 'You’re marked available for the whole slot.' },
}

export function bookingAvailabilityTitle(status: AvailabilityStatus) {
  return availabilityCopy[status].title
}

export function BookingAvailability({ event, slot, zone, status, problem, calendar, update, makeAvailable, next, back }: {
  event: ForumEvent
  slot: Slot
  zone: string
  status: AvailabilityStatus
  problem: string | null
  calendar?: ReactNode
  update: () => void
  makeAvailable: () => Promise<void>
  next: () => void
  back: () => void
}) {
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)
  const available = status === 'available'

  async function submit() {
    if (problem || pending.current) return
    pending.current = true
    setSaving(true)
    try { await makeAvailable() } finally {
      pending.current = false
      setSaving(false)
    }
  }

  return <div className={`booking-review${calendar ? '' : ' booking-availability'}`}>
    <BookingTime {...{ slot, event, zone }} />
    <p data-dialog-focus tabIndex={-1} role={problem ? 'status' : undefined}>
      {problem ?? (calendar && !available ? 'Mark the whole slot available to continue.' : availabilityCopy[status].message)}
    </p>
    {!problem && calendar}
    <div className="booking-availability-actions">
      {!problem && (calendar || available ?
        <button type="button" className="forum-button primary" disabled={!available || saving} onClick={next}>
          Continue to booking
        </button> : <button type="button" className="forum-button primary" disabled={saving} onClick={() => void submit()}>
          {saving ? 'Saving…' : 'Just make me available for that slot'}
        </button>)}
      {!problem && !calendar && !available && <button type="button" className="booking-availability-link" disabled={saving} onClick={update}>
        Update my availability
      </button>}
      <button type="button" className="booking-availability-link" disabled={saving} onClick={back}>
        {!problem && !calendar && status === 'unavailable' ? 'Ah yes, I’m not available' : 'Back to Programme'}
      </button>
    </div>
  </div>
}

export function SlotBookingChoices({ event, slotId, zone, proposals, preferredId, choose }: {
  event: ForumEvent
  slotId: string
  zone: string
  proposals: Session[]
  preferredId?: string | null
  choose: (sessionId: string) => void
}) {
  const slot = event.published.slots.find(item => item.id === slotId)
  const preferred = proposals.find(proposal => proposal.id === preferredId)
  const choices = preferred ? [preferred, ...proposals.filter(proposal => proposal !== preferred)] : proposals

  return <div className="booking-review booking-session-choices">
    {slot && <BookingTime {...{ slot, event, zone }} />}
    {choices.length > 0 ? <ul role="list">
      {choices.map((proposal, index) => <li key={proposal.id}>
        <button type="button" data-dialog-focus={index === 0 ? '' : undefined} onClick={() => choose(proposal.id)}>
          {proposal.title}
        </button>
      </li>)}
    </ul> : <p role="status" tabIndex={-1} data-dialog-focus>This slot is no longer available for your sessions.</p>}
  </div>
}

export function SlotBooking({ event, actorId, zone, availability, editions, now, review, confirm, back, backLabel }: {
  event: ForumEvent
  actorId: string | null
  zone: string
  availability: Availability[]
  editions: ForumEvent[]
  now: number
  review: BookingReview
  confirm: () => Promise<void>
  back: () => void
  backLabel: string
}) {
  const [saving, setSaving] = useState(false)
  const submitting = useRef(false)
  const session = event.sessions.find(item => item.id === review.sessionId)
  const slot = event.published.slots.find(item => item.id === review.slotId)
  const problem = bookingReviewProblem(event, actorId, review, now, editions)
  const releasing = review.action === 'release'
  const metrics = !releasing && session && slot && audienceForSlot(event, availability, session.id, slot.id, now, editions)
  const interested = metrics ? metrics.full + metrics.partial + metrics.maybe + metrics.unavailable + metrics.unknown : 0

  async function submit() {
    if (problem || submitting.current) return
    submitting.current = true
    setSaving(true)
    try { await confirm() } finally {
      submitting.current = false
      setSaving(false)
    }
  }

  return (
    <div className="booking-review">
      {session && <div className="booking-review-proposal" tabIndex={-1} data-dialog-focus>
        <strong>{session.title}</strong> <CategoryLabel category={session.format} />
      </div>}
      {slot && <BookingTime {...{ slot, event, zone }} />}
      {!problem && metrics && <section className="booking-review-audience" aria-label="Audience availability">
        <div className="booking-review-totals">
          <span className="booking-review-metric"><Icon name="users" size={16} /><strong>{interested}</strong> interested</span>
          <span className="booking-review-metric"><Icon name="warning" size={16} /><strong>{metrics.clashing}</strong> with clashes</span>
        </div>
        <dl className="booking-review-availability">
          <div><dt>Fully available</dt><dd>{metrics.full}</dd></div>
          <div><dt>Partly available</dt><dd>{metrics.partial}</dd></div>
          <div><dt>Maybe</dt><dd>{metrics.maybe}</dd></div>
          <div><dt>Unavailable</dt><dd>{metrics.unavailable}</dd></div>
          <div><dt>Unknown</dt><dd>{metrics.unknown}</dd></div>
        </dl>
        {metrics.conflicts.length > 0 && <ul className="booking-review-clashes" aria-label="Concurrent sessions with shared interest">
          {metrics.conflicts.map(conflict => <li key={conflict.sessionId}>
            <strong>{conflict.count}</strong><span className="forum-sr-only"> also interested in </span><span>{conflict.title}</span>
          </li>)}
        </ul>}
      </section>}
      {problem && <p role="status" className="booking-review-problem">{problem}</p>}
      <div className="forum-form-actions">
        {isBookingOpen(event, now) && <button type="button" className="forum-button primary" disabled={Boolean(problem) || saving} onClick={() => void submit()}>
          {releasing ? 'Release slot' : review.currentSlotId ? 'Move here' : 'Claim slot'}
        </button>}
        <button type="button" className="forum-button subtle" disabled={saving} onClick={back}>{backLabel}</button>
      </div>
    </div>
  )
}
