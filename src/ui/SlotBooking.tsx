import { useEffect, useId, useRef, useState } from 'react'
import { audienceForSlot, bookingProblem } from '../core/actions'
import type { Availability, ForumEvent, Session, Slot } from '../core/model'
import { formatDate } from '../core/time'
import { CategoryLabel } from './CategoryLabel'
import { timeRange, timeZoneLabel } from './Programme'
import type { ForumPanelProps } from './props'

type BookingProps = Pick<ForumPanelProps, 'event' | 'actor' | 'zone' | 'dispatch'> & { availability: Availability[] }
export type BookingTarget = { sessionId: string } | { slotId: string; sessionIds: string[] }

function SlotTime({ slot, event, zone }: { slot: Slot; event: ForumEvent; zone: string }) {
  const room = event.rooms.find(item => item.id === slot.roomId)
  return (
    <div className="booking-slot-time">
      <time dateTime={slot.start}>{formatDate(slot.start, zone)} · {timeRange(slot, zone)} · {timeZoneLabel(zone)}</time>
      {room && <span>{room.name}</span>}
    </div>
  )
}

function SlotAudience({ event, availability, session, slot }: Pick<BookingProps, 'event' | 'availability'> & { session: Session; slot: Slot }) {
  const metrics = audienceForSlot(event, availability, session.id, slot.id)
  return (
    <>
      <dl className="session-thread-metrics">
        <div><dt>Fully available</dt><dd>{metrics.full}</dd></div>
        <div><dt>Partially available</dt><dd>{metrics.partial}</dd></div>
        <div><dt>Unavailable</dt><dd>{metrics.unavailable}</dd></div>
        <div><dt>Unknown</dt><dd>{metrics.unknown}</dd></div>
        <div><dt>{metrics.clashing === 1 ? 'Agenda clash' : 'Agenda clashes'}</dt><dd>{metrics.clashing}</dd></div>
      </dl>
      {metrics.conflicts.length > 0 && <small>Clashes with {metrics.conflicts.map(conflict => `${conflict.title} (${conflict.count})`).join(', ')}</small>}
    </>
  )
}

export function BookingOptions({ event, availability, actor, zone, dispatch, session, heading, targetSlot, onClaimed, onPendingChange }: BookingProps & {
  session: Session
  heading: string
  targetSlot?: Slot
  onClaimed?: (session: Session, slot: Slot) => void
  onPendingChange?: (pending: boolean) => void
}) {
  const [pending, setPending] = useState(false)
  const activeBooking = event.bookings.find(booking => booking.sessionId === session.id)
  const showHeading = Boolean(targetSlot) || !onClaimed
  const slots = targetSlot ? [targetSlot] : event.published.slots.filter(slot => slot.format === session.format)
  const options = slots.map(slot => ({
    slot,
    active: activeBooking?.slotId === slot.id,
    problem: bookingProblem(event, actor?.id ?? null, session.id, slot.id),
  })).sort((a, b) => Number(b.active) - Number(a.active) ||
    Number(Boolean(a.problem)) - Number(Boolean(b.problem)) || Date.parse(a.slot.start) - Date.parse(b.slot.start))

  async function book(slot: Slot) {
    setPending(true)
    onPendingChange?.(true)
    try {
      if (await dispatch({
        type: 'book', sessionId: session.id, slotId: slot.id,
        unplannedOnly: activeBooking ? undefined : true,
      })) onClaimed?.(session, slot)
    } finally {
      setPending(false)
      onPendingChange?.(false)
    }
  }

  async function release() {
    setPending(true)
    try {
      await dispatch({ type: 'release', sessionId: session.id })
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="session-thread-booking" aria-labelledby={showHeading ? heading : undefined}>
      {showHeading && <h3 id={heading} tabIndex={-1}>{targetSlot ? 'Expected audience' : activeBooking ? 'Manage booking' : 'Book a slot'}</h3>}
      <p>Estimates use the availability and agendas of people who saved this session.</p>
      {options.length > 0 ? (
        <ul className="session-thread-slots">{options.map(({ slot, active, problem }) => (
          <li key={slot.id}>
            <div>
              {!targetSlot && <SlotTime {...{ slot, event, zone }} />}
              {active && <small>Current booking</small>}
              <SlotAudience {...{ event, availability, session, slot }} />
              {problem && !active && <small>{problem}</small>}
            </div>
            {active
              ? <button type="button" className="forum-button" disabled={pending} onClick={() => void release()}>Release slot</button>
              : <button type="button" className={targetSlot ? 'forum-button primary' : 'forum-button'}
                disabled={Boolean(problem) || pending} onClick={() => void book(slot)}>
                {activeBooking ? 'Move here' : 'Claim slot'}
              </button>}
          </li>
        ))}</ul>
      ) : <p>There are no published {session.format} slots.</p>}
    </section>
  )
}

export function SlotBooking({ target, close, ...panels }: BookingProps & {
  target: BookingTarget
  close: (booking?: { session: Session; slot: Slot }) => void
}) {
  const { event, actor, zone } = panels
  const heading = useId()
  const [proposalId, setProposalId] = useState('')
  const [claiming, setClaiming] = useState(false)
  const [confirmation, setConfirmation] = useState<{ session: Session; slot: Slot }>()
  const done = useRef<HTMLButtonElement>(null)
  const slot = 'slotId' in target ? event.published.slots.find(item => item.id === target.slotId) : undefined
  const sessionIds = 'sessionId' in target ? [target.sessionId] : target.sessionIds
  const proposals = event.sessions.filter(session => session.ownerId === actor?.id && sessionIds.includes(session.id))
  const session = proposals.length === 1 ? proposals[0] : proposals.find(proposal => proposal.id === proposalId)
  const booked = session && event.bookings.some(booking => booking.sessionId === session.id)

  useEffect(() => {
    if (confirmation) done.current?.focus()
  }, [confirmation])

  if (confirmation) return (
    <div className="slot-booking-flow">
      <p role="status"><strong>{confirmation.session.title}</strong> is booked.</p>
      <SlotTime slot={confirmation.slot} {...{ event, zone }} />
      <button ref={done} type="button" className="forum-button" onClick={() => close(confirmation)}>Done</button>
    </div>
  )

  if (event.phase !== 'booking' && event.phase !== 'extension') return <p>Booking is closed.</p>
  if ('slotId' in target && !slot) return <p>This slot is no longer published.</p>
  if (!proposals.length) return <p>Choose a profile that owns a proposal for this booking.</p>

  return (
    <div className="slot-booking-flow">
      {slot && <div className="slot-booking-target">
        <CategoryLabel category={slot.format} />
        <SlotTime {...{ slot, event, zone }} />
      </div>}
      {proposals.length > 1
        ? <label className="slot-booking-select">Your proposal
          <select data-dialog-focus value={proposalId} disabled={claiming} onChange={change => setProposalId(change.currentTarget.value)}>
            <option value="">Choose a proposal</option>
            {proposals.map(proposal => <option key={proposal.id} value={proposal.id}>{proposal.title}</option>)}
          </select>
        </label>
        : <p><strong>{session?.title}</strong>{!slot && session && <> <CategoryLabel category={session.format} /></>}</p>}
      {booked ? <p>This session already has a booking. Open its session details to move or release it.</p>
        : session && <BookingOptions key={session.id} {...panels} {...{ session, heading }}
          targetSlot={slot} onPendingChange={setClaiming} onClaimed={(session, slot) => setConfirmation({ session, slot })} />}
    </div>
  )
}
