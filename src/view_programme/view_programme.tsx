import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { audienceForSlot } from '../claim_slot/check_booking'
import { mainRoom } from '../draft_programme/configure_rooms'
import { activeBooking, canBookProposal, sessionBookings, sessionStatus } from '../claim_slot/check_booking'
import { formats } from '../open_forum/model'
import type { Availability } from '../share_availability/model'
import type { Booking, ForumEvent, Phase, Room } from './model'
import type { Format, Profile, Session } from '../open_forum/model'
import type { Interval } from '../time'
import { conferenceTimeZone, formatDate, formatTime, overlaps, resolveWallTime, wallTime } from '../time'
import { CategoryLabel, categoryName } from '../shared/category_label'
import { Icon } from '../shared/icon'
import { InterestButton } from '../browse_sessions/bookmark_session'
import type { InterestAction } from '../browse_sessions/bookmark_session'
import type { PosterSlotSelection } from './view_poster_slot'
import { proposalsForSlot, slotChoices } from '../claim_slot/choose_slot'
import type { SlotChoice } from '../claim_slot/choose_slot'
import { agendaSchedule, programmeDays, scheduledItems } from './lay_out_programme'
import type { ProgrammeDay, ScheduleItem } from './lay_out_programme'
import type { ForumPanelProps } from '../open_forum/props'
import { matchesSession, panelSpeakerStatus, sessionByline } from '../browse_sessions/filter_sessions'
import { editionStage, isBookingOpen } from '../plan_edition/edition_stage'
import { venueLink } from '../plan_edition/edition_venue'
import '../claim_slot/claim_slot.css'

export function label(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}

export function timeZoneLabel(zone: string) {
  return zone === conferenceTimeZone ? conferenceTimeZone : `Your time (${zone.replaceAll('_', ' ')})`
}

export function displayTime(instant: string, zone: string) {
  const clock = formatTime(instant, zone)
  if (zone === conferenceTimeZone || resolveWallTime(wallTime(instant, zone), zone).length < 2) return clock
  const offset = new Intl.DateTimeFormat('en', {
    timeZone: zone, timeZoneName: 'shortOffset',
  }).formatToParts(new Date(instant)).find(part => part.type === 'timeZoneName')?.value
  return `${clock} ${offset ?? ''}`.trim()
}

export function timeRange(interval: Interval, zone: string) {
  return `${displayTime(interval.start, zone)}–${endOf(interval, zone)}`
}

function dayOf(instant: string, zone: string) {
  return wallTime(instant, zone).slice(0, 10)
}

export function programmeSessionAnchor(eventId: string, sessionId: string, slotId?: string) {
  const session = `programme/${encodeURIComponent(eventId)}/${encodeURIComponent(sessionId)}`
  return slotId ? `${session}/${encodeURIComponent(slotId)}` : session
}

export function programmePosterSlotAnchor(eventId: string, slotId: string) {
  return `poster-slot/${encodeURIComponent(eventId)}/${encodeURIComponent(slotId)}`
}

export function programmeSlotAnchor(eventId: string, slotId: string) {
  return `programme-slot/${encodeURIComponent(eventId)}/${encodeURIComponent(slotId)}`
}

function endOf(interval: Interval, zone: string) {
  const nextDay = dayOf(interval.start, zone) !== dayOf(interval.end, zone)
  return `${nextDay ? `${formatDate(interval.end, zone)} ` : ''}${displayTime(interval.end, zone)}`
}

export function distinctDestination(room?: Pick<Room, 'name' | 'destination'>) {
  const destination = room?.destination.trim()
  return destination && destination.toLowerCase() !== room?.name.trim().toLowerCase() ? destination : ''
}

export function RoomLabel({ room, showDestination }: { room?: Pick<Room, 'name' | 'destination'>; showDestination: boolean }) {
  if (!room) return null
  const destination = showDestination && distinctDestination(room)
  return <span className="forum-room">{room.name}{destination && ` · ${destination}`}</span>
}

interface ProgrammeProps extends Omit<ForumPanelProps, 'dispatch'> {
  selectSession: (id: string, focus?: 'comments', slotId?: string) => void
  selectPosterSlot: (selection: PosterSlotSelection) => void
  bookSlot: (slotId: string, sessionId?: string) => void
  releaseSlot: (slotId: string, sessionId: string) => void
  setSwap: (sessionId: string, slotId: string, open: boolean) => Promise<boolean>
  chooseSlot: (sessionId?: string, slotId?: string) => void
  exitBooking: () => void
  requestSlots: (sessionId?: string) => void
  bookingSelection?: { sessionId: string | null; slotId?: string }
  bookingResult?: { slotId: string; message: string }
  availability: Availability[]
  toggleInterest: InterestAction
  identify: () => void
  bookingEvent: ForumEvent
  forumSessions: Session[]
  editions: ForumEvent[]
  now: number
  agenda?: boolean
  focusSession?: string | null
  focusSlot?: string | null
  editionDiscussion?: ReactNode
}

const programmeStatus: Record<Phase, { title: string; summary?: string }> = {
  gathering: { title: 'Gathering proposals and availability', summary: 'Share when you can attend to help organizers choose dates.' },
  planning: { title: 'Draft programme', summary: 'Publishing confirms dates and opens booking.' },
  booking: { title: 'Booking open' },
  extension: { title: 'Adding slots' },
  live: { title: 'Live programme' },
}

function JoinConference({ url }: { url: string }) {
  return <a className="forum-button primary" href={url} target="_blank" rel="noreferrer">Join conference</a>
}

function ProgrammeStatus({ event, actor, now, canChooseSlot, editionDiscussion }: Pick<ProgrammeProps, 'event' | 'actor' | 'now' | 'editionDiscussion'> & {
  canChooseSlot: boolean
}) {
  const { phase } = event
  const stage = editionStage(event, now)
  const { title, summary } = stage === 'past' ? { title: 'Past programme', summary: undefined }
    : programmeStatus[stage === 'live' ? 'live' : phase]
  const canOrganize = actor && event.organizerIds.includes(actor.id)
  const link = stage === 'live' ? venueLink(event.meetingUrl) : null

  let action
  if (canOrganize && ((stage === 'draft' && phase === 'planning') || (stage === 'confirmed' && phase === 'extension'))) {
    action = <a className="forum-button" href="#organizer">Open programme editor</a>
  } else if (stage === 'draft') {
    action = canOrganize
      ? <a className="forum-button" href="#organizer">Review availability</a>
      : <a className="forum-button" href="#availability">Share availability</a>
  } else if (link) {
    action = <JoinConference url={link} />
  }

  return (
    <header className="forum-programme-status">
      <div>
        <h2 id="programme-status-heading" tabIndex={-1}>{canChooseSlot ? 'Choose a slot' : title}</h2>
        {summary && <p>{summary}</p>}
      </div>
      <div className="forum-programme-status-actions">{action}{editionDiscussion}</div>
    </header>
  )
}

type SlotAudience = Extract<SlotChoice, { kind: 'available' }>['audience']

function AudienceSummary({ audience, id }: { audience: SlotAudience; id: string }) {
  const { full, partial, maybe, unavailable, unknown, clashing } = audience
  const total = full + partial + maybe + unavailable + unknown
  const availability = `${full} of ${total} interested ${total === 1 ? 'person' : 'people'} available, ${maybe} maybe${unknown ? `, ${unknown} unknown` : ''}`
  const clashes = `${clashing} ${clashing === 1 ? 'person has an agenda clash' : 'people have agenda clashes'}`
  return <span className="forum-slot-audience" id={id}>
    <span className="forum-slot-metric" title={availability}><Icon name="users" size={14} /><span aria-hidden="true">{full}/{total}{maybe > 0 && ` · ${maybe} maybe`}</span><span className="forum-sr-only">{availability}.</span></span>
    <span className="forum-slot-metric" title={clashes}><Icon name="warning" size={14} /><span aria-hidden="true">{clashing}</span><span className="forum-sr-only">{clashes}.</span></span>
  </span>
}

export function BookingSwap({ booking, session, actor, setSwap, discuss }: {
  booking: Booking
  session: Session
  actor: Profile | null
  setSwap: ProgrammeProps['setSwap']
  discuss: () => void
}) {
  const [saving, setSaving] = useState(false)
  const own = actor?.id === session.ownerId
  const open = Boolean(booking.openToSwap)
  if (!own && !open) return null
  return <button type="button" className="forum-booking-icon" aria-label={`Open to swap · ${session.title}`}
    aria-pressed={own ? open : undefined} data-swap={open ? 'open' : 'closed'} title={own ? 'Open to swap' : 'Open to swap · Discuss in proposal'} disabled={saving}
    onClick={async () => {
      if (!own) { discuss(); return }
      if (saving) return
      setSaving(true)
      try { await setSwap(session.id, booking.slotId, !open) } finally { setSaving(false) }
    }}><Icon name="swap" size={16} /></button>
}

function Schedule({ day, zone, event, actor, profiles, selectSession, selectPosterSlot, bookSlot, openSlots, chooseSlot, now, manageableIds,
  selected, movingSessionId, choices, choosing, targetSlotId, bookingResult, toggleInterest, setSwap, agenda, searching }: Pick<ProgrammeProps,
  'zone' | 'event' | 'actor' | 'profiles' | 'selectSession' | 'selectPosterSlot' | 'bookSlot' | 'chooseSlot' | 'setSwap' | 'agenda' | 'bookingResult' | 'now'> & {
  day: ProgrammeDay
  openSlots: Map<string, SlotAudience | undefined>
  selected?: Session
  movingSessionId?: string
  choices: Map<string, SlotChoice>
  choosing: boolean
  targetSlotId?: string
  searching: boolean
  toggleInterest: InterestAction
  manageableIds: Set<string>
}) {
  const { rooms, boundaries, entries } = day
  const scrollRef = useRef<HTMLDivElement>(null)
  const [hasMoreRooms, setHasMoreRooms] = useState(false)
  const stage = editionStage(event, now)
  const showDestinations = stage === 'live' || stage === 'past'
  const bookingOpen = isBookingOpen(event, now)
  const plenaryRoom = mainRoom(event) ?? { name: 'Main stage', destination: '' }
  const timeLabels = boundaries.map(instant => new Date(instant).toISOString())
  const rowSizes = boundaries.slice(1).map((end, index) => {
    const quarters = (end - boundaries[index]) / (15 * 60_000)
    return `minmax(${Math.min(quarters, 4) * .85}rem, auto)`
  })
  const style = {
    '--schedule-rooms': Math.max(rooms.length, 1),
    gridTemplateRows: ['auto', ...rowSizes, 'auto'].join(' '),
  } as CSSProperties

  useLayoutEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return
    const measure = () => setHasMoreRooms(scroller.scrollWidth > scroller.clientWidth)
    const observer = new ResizeObserver(measure)
    observer.observe(scroller)
    measure()
    return () => observer.disconnect()
  }, [rooms.length])

  return (
    <div ref={scrollRef} className="forum-schedule-scroll" role="region" tabIndex={hasMoreRooms ? 0 : undefined}
      aria-label={hasMoreRooms ? 'Programme times and rooms. Scroll horizontally for more rooms.' : 'Programme times and rooms'}>
      {hasMoreRooms && <p className="forum-schedule-scroll-hint" aria-hidden="true">Scroll for more rooms ↔</p>}
      <div className="forum-schedule" style={style}>
        {rooms.length > 0 && <div className="forum-schedule-heading forum-time" style={{ gridArea: '1 / 1' }} aria-hidden="true">Time</div>}
        {rooms.map((id, index) => {
          const name = event.rooms.find(room => room.id === id)?.name ?? id
          return <div key={id} id={`programme-room-${day.date}-${index}`} className="forum-schedule-heading" style={{ gridArea: `1 / ${index + 2}` }}>
            {name}
          </div>
        })}
        {timeLabels.map((instant, index) => (
          <div key={instant} className="forum-time" style={{ gridArea: `${index + 2} / 1` }} aria-hidden="true">
            <time dateTime={instant}>{displayTime(instant, zone)}</time>
          </div>
        ))}
        {timeLabels.map((instant, index) => (
          <div key={instant} className="forum-schedule-line" style={{ gridArea: `${index + 2} / 2 / auto / -1` }} aria-hidden="true" />
        ))}
        {rooms.map((id, index) => <div key={id} className="forum-schedule-column"
          style={{ gridRow: '2 / -1', gridColumn: index + 2 }} aria-hidden="true" />)}
        {entries.map(({ item, from, to, continued }) => {
          const key = `${item.id}-${from}`
          const row = `${from + 2} / ${to + 2}`
          const range = timeRange({ start: timeLabels[from], end: timeLabels[to] }, zone)
          const timing = continued ? `Continued · ${range}` : range
          if (item.type === 'block') return (
            <article key={key} className="forum-schedule-item forum-schedule-block" data-category={item.kind}
              style={{ gridRow: row, gridColumn: '2 / -1' }}>
              <div className="forum-schedule-block-content">
                <h3>{item.title}</h3>
                <span className="forum-sr-only">{timing}</span>
                {showDestinations && item.kind !== 'break' && <RoomLabel room={plenaryRoom} showDestination />}
              </div>
            </article>
          )

          const column = rooms.indexOf(item.roomId)
          const room = event.rooms.find(room => room.id === item.roomId)
          const destination = showDestinations && distinctDestination(room)
          const timeId = `programme-time-${day.date}-${encodeURIComponent(key)}`
          const audienceId = `${timeId}-audience`
          const context = `programme-room-${day.date}-${column} ${timeId}`
          const anchor = !agenda && !continued ? programmeSlotAnchor(event.id, item.id) : undefined
          const poster = item.format === 'poster'
          const bookable = bookingOpen && Date.parse(item.end) > now
          const bookings = new Map(event.bookings.filter(booking => booking.slotId === item.id).map(booking => [booking.sessionId, booking]))
          const choice = choices.get(item.id)
          const current = choice?.kind === 'current'
          const audience = choice?.kind === 'available' ? choice.audience : openSlots.get(item.id)
          const result = !continued && bookingResult?.slotId === item.id ? bookingResult : undefined
          const posterCount = `${item.sessions.length} ${searching ? 'matching ' : ''}${item.sessions.length === 1 ? 'poster' : 'posters'}`
          const swapCount = bookable ? item.sessions.filter(session => bookings.get(session.id)?.openToSwap).length : 0
          const missedCount = item.sessions.filter(session => bookings.get(session.id)?.missed).length
          const full = bookings.size >= item.capacity
          const canOpen = choice?.kind === 'available' || openSlots.has(item.id)
          const blocked = choice?.kind === 'blocked' ? choice.reason : !choice && choosing && !canOpen
            ? selected ? `${categoryName(item.format)} slot, incompatible with this proposal` : 'None of your sessions can use this slot'
            : undefined
          const openName = poster ? `${item.open} poster ${item.open === 1 ? 'place' : 'places'} open` : `Open ${item.format} slot`
          const openContent = <>
            <span className="forum-open-card-label" aria-hidden="true"><Icon name={blocked ? 'lock' : 'plus'} size={17} />
              {poster && item.sessions.length ? <span className="forum-open-count">{item.open} left</span> : <>
                {categoryName(item.format)}{poster && <span className="forum-open-count">· {item.open} left</span>}
              </>}
            </span>
            {audience && <AudienceSummary audience={audience} id={audienceId} />}
          </>
          return (
            <div key={key} className="forum-schedule-item forum-schedule-slot" data-category={item.format} id={anchor}
              data-slot-choice={choice?.kind} data-slot-target={item.id === targetSlotId || undefined} data-filled={item.sessions.length > 0 || undefined}
              tabIndex={anchor ? -1 : undefined}
              style={{ gridRow: row, gridColumn: column + 2 }}>
              <span id={timeId} className="forum-sr-only">{timing}</span>
              {destination && <span className="forum-slot-time">{destination}</span>}
              {poster && item.sessions.length > 0 && <div className="forum-poster-card-heading">
                <h3 className="forum-schedule-session"><button type="button" className="forum-session-title forum-poster-card-button"
                  id={continued ? undefined : programmePosterSlotAnchor(event.id, item.id)}
                  aria-haspopup="dialog" aria-describedby={context} aria-label={posterCount} title={posterCount}
                  onClick={() => selectPosterSlot({ slotId: item.id, sessionIds: item.sessions.map(session => session.id) })}>
                    {posterCount}
                  </button></h3>
                {swapCount > 0 && <span className="forum-slot-metric" title={`${swapCount} open to swap`} role="img" aria-label={`${swapCount} open to swap`}><Icon name="swap" size={16} />{swapCount}</span>}
                {missedCount > 0 && <span className="session-missed-booking">{missedCount} missed</span>}
                {bookable && !agenda && full && !swapCount && <span className="forum-booking-state" title="Poster slot full" role="img" aria-label="Poster slot full"><Icon name="lock" size={14} /></span>}
                {current && <span className="forum-booking-state" title="Current booking" role="img" aria-label="Current booking"><Icon name="check" size={16} /></span>}
              </div>}
              {result && <p className="forum-booking-result" role="status">{result.message}</p>}
              {!poster && item.sessions.map(session => {
                const { author, speakerCredits } = sessionByline(session, profiles)
                const speakerStatus = panelSpeakerStatus(session)
                const anchor = !agenda && !continued ? programmeSessionAnchor(event.id, session.id, item.id) : undefined
                const booking = bookings.get(session.id)
                const own = actor?.id === session.ownerId
                return (
                  <article key={session.id} className="forum-schedule-session" aria-label={session.title} aria-describedby={context}
                    id={anchor} tabIndex={anchor ? -1 : undefined}>
                    <h3><button type="button" className="forum-session-title" aria-haspopup="dialog" onClick={() => selectSession(session.id, undefined, item.id)}>{session.title}</button></h3>
                    <div className="forum-schedule-session-details">
                      <div className="forum-session-meta">
                        <span className="forum-booked-format">{categoryName(session.format)}</span>
                        {booking?.missed && <span className="session-missed-booking">Missed booking</span>}
                        {booking && !booking.missed && Date.parse(item.end) <= now && <span className="session-lifecycle">Past</span>}
                        {!selected && <span>{[author, speakerCredits, speakerStatus].filter(Boolean).join(' · ')}</span>}
                      </div>
                      <div className="forum-booked-actions">
                        <InterestButton {...{ session, actor }} toggle={toggleInterest} />
                        {bookable && booking && !booking.missed && <BookingSwap {...{ booking, session, actor, setSwap }} discuss={() => selectSession(session.id, 'comments', item.id)} />}
                        {bookable && !agenda && manageableIds.has(session.id) && <button type="button" className="forum-booking-icon forum-manage-booking" aria-label={`Manage booking · ${session.title}`}
                          title={current ? 'Current booking' : 'Manage booking'} onClick={() => chooseSlot(session.id, item.id)}><Icon name={current ? 'check' : 'calendar'} size={16} /></button>}
                        {bookable && !agenda && !own && !booking?.openToSwap && <span className="forum-booking-state" title="Slot booked" role="img" aria-label="Slot booked"><Icon name="lock" size={14} /></span>}
                      </div>
                    </div>
                  </article>
                )
              })}
              {item.open > 0 && (canOpen ? <button type="button" className="forum-open-card forum-book-slot"
                aria-haspopup="dialog" aria-label={`Review ${openName.toLowerCase()}`}
                aria-describedby={audience ? `${context} ${audienceId}` : context}
                onClick={click => {
                  click.currentTarget.focus({ preventScroll: true })
                  if (movingSessionId) bookSlot(item.id, movingSessionId)
                  else bookSlot(item.id)
                }}>{openContent}</button>
                : <div className="forum-open-card" data-blocked={Boolean(blocked) || undefined}
                  tabIndex={blocked ? 0 : undefined} role="group" aria-label={blocked ?? openName} aria-describedby={context} title={blocked ?? openName}>{openContent}</div>)}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function SavedProposals({ sessions, actor, selectSession, toggleInterest }: Pick<ProgrammeProps, 'actor' | 'selectSession' | 'toggleInterest'> & {
  sessions: Session[]
}) {
  return (
    <section className="forum-unscheduled" aria-labelledby="unscheduled-heading">
      <h2 id="unscheduled-heading">Saved proposals</h2>
      <ul className="forum-proposal-list">
        {sessions.map(session => (
          <li key={session.id}>
            <button type="button" className="forum-session-title" onClick={() => selectSession(session.id)}>{session.title}</button>
            <div className="forum-session-meta"><CategoryLabel category={session.format} /></div>
            <InterestButton {...{ session, actor }} toggle={toggleInterest} />
          </li>
        ))}
      </ul>
    </section>
  )
}

function revealSlot(eventId: string, slotId: string, select = false) {
  const cell = document.getElementById(programmeSlotAnchor(eventId, slotId))
  const target = (select && cell?.querySelector<HTMLButtonElement>('.forum-book-slot, .forum-manage-booking')) || cell
  target?.scrollIntoView({ block: 'center', inline: 'center' })
  target?.focus({ preventScroll: true })
}

function RequestSlotAction({ onClick }: { onClick: () => void }) {
  return <button type="button" className="forum-booking-text-action" aria-haspopup="dialog" onClick={onClick}>Request more slots</button>
}

function BookingHeader({ selected, current, noSlots, staleTarget, exitBooking,
  releaseSlot, requestSlots }: Pick<ProgrammeProps, 'exitBooking' | 'releaseSlot' | 'requestSlots'> & {
  selected?: Session
  current?: string
  noSlots: boolean
  staleTarget: boolean
}) {
  const heading = current ? 'Manage booking' : 'Choose a slot'
  return (
    <header className="forum-booking-header">
      <div className="forum-booking-heading-row">
        <h2 id="programme-booking-heading" tabIndex={-1}>
          {selected ? `${heading} for “${selected.title}”` : heading}
        </h2>
        <button type="button" className="forum-booking-icon" aria-label="Exit slot selection" title="Exit slot selection" onClick={exitBooking}><Icon name="close" /></button>
      </div>
      {staleTarget && <p role="status">This slot is no longer available for this session.</p>}
      {current && selected && <button type="button" className="forum-booking-text-action" aria-haspopup="dialog"
        onClick={() => releaseSlot(current, selected.id)}>Release slot</button>}
      {noSlots && <div className="forum-booking-actions">
        <p role="status">{selected ? `No ${current ? 'other ' : ''}${selected.format} slots are available.` : 'No slots are available for your sessions.'}</p>
        {!current && <RequestSlotAction onClick={() => requestSlots(selected?.id)} />}
      </div>}
    </header>
  )
}

export function Programme({ event, bookingEvent, actor, profiles, zone, selectSession, selectPosterSlot, bookSlot, chooseSlot, requestSlots,
  releaseSlot, setSwap, exitBooking, bookingSelection, bookingResult, availability, toggleInterest, identify, agenda: agendaView,
  forumSessions, editions, now, focusSession, focusSlot, editionDiscussion }: ProgrammeProps) {
  const [format, setFormat] = useState<Format | 'all'>('all')
  const [query, setQuery] = useState('')
  const returnTo = useRef<string | null>(null)
  const allItems = scheduledItems(event, now)
  const bookingOpen = isBookingOpen(event, now)
  const agendaVenue = agendaView && editionStage(event, now) === 'live' ? venueLink(event.meetingUrl) : null
  const ownedProposals = !agendaView && bookingOpen && actor ? forumSessions.filter(session => session.ownerId === actor.id &&
    (activeBooking(event, session.id, now) || (canBookProposal(editions, event, session.id, now) &&
      event.published.slots.some(slot => slot.format === session.format && Date.parse(slot.end) > now)))) : []
  const manageableIds = new Set(ownedProposals.map(session => session.id))
  const waitingProposals = ownedProposals.filter(session => sessionStatus(sessionBookings(editions, session.id), now) === 'Unplanned')
  const selected = ownedProposals.find(proposal => proposal.id === bookingSelection?.sessionId)
  const selectedId = selected?.id
  const choosing = bookingOpen && Boolean(bookingSelection) && !agendaView
  const targetId = selected ? bookingSelection?.slotId : undefined
  const choices = selected && actor ? slotChoices(bookingEvent, availability, actor.id, selected, now, editions) : new Map<string, SlotChoice>()
  const openSlots = new Map<string, SlotAudience | undefined>()
  if (!selected && actor && waitingProposals.length > 0) {
    for (const item of allItems) {
      if (item.type !== 'slot' || item.open <= 0) continue
      const candidates = proposalsForSlot(bookingEvent, actor.id, item.id, now, editions)
      if (!candidates.length) continue
      const audience = candidates.length === 1 ? audienceForSlot(bookingEvent, availability, candidates[0].id, item.id, now, editions) : undefined
      openSlots.set(item.id, audience)
    }
  }
  const personalSchedule = actor ? agendaSchedule(allItems, event.bookings, actor.id) : []
  const personalSlots = personalSchedule.filter(item => item.type === 'slot')
  const activeAgendaSlots = personalSlots.filter(slot => Date.parse(slot.end) > now)
  const conflicting = activeAgendaSlots.filter(slot => activeAgendaSlots.some(other => other !== slot && overlaps(slot, other)))
    .flatMap(slot => slot.sessions)
  const needle = query.trim().toLowerCase()
  const matches = (session: Session) => matchesSession(session, sessionByline(session, profiles), needle, format)
  const visibleItems = agendaView ? personalSchedule : allItems.flatMap((item): ScheduleItem[] => {
    if (choosing) return [item]
    if (item.type === 'block') return format === 'all' && item.title.toLowerCase().includes(needle) ? [item] : []
    const sessions = item.sessions.filter(matches)
    const open = !needle && (format === 'all' || format === item.format) ? item.open : 0
    return sessions.length || open ? [{ ...item, sessions, open }] : []
  })
  const days = programmeDays(visibleItems, event.rooms.map(room => room.id), zone)
  const noSlots = selected ? ![...choices.values()].some(choice => choice.kind === 'available') : openSlots.size === 0
  const current = selected && activeBooking(event, selected.id, now)?.slotId
  const movingSessionId = current ? selectedId : undefined
  const targetKind = targetId && choices.get(targetId)?.kind
  const targetChoice = targetKind === 'available' || targetKind === 'current' ? targetId : undefined
  const targetUnavailable = Boolean(targetId && !targetChoice)
  const requestAfterTimetable = !agendaView && bookingOpen && (!choosing || (!current && !noSlots))
  const savedProposals = agendaView && actor ? forumSessions.filter(session => session.interested.includes(actor.id) &&
    sessionStatus(sessionBookings(editions, session.id), now) === 'Unplanned') : []

  const revealLinkedSession = useEffectEvent((id: string, slotId: string | null | undefined) => {
    const history = sessionBookings([event], id)
    const targetSlot = slotId ?? history.find(({ booking }) => !booking.missed)?.slot.id ?? history[0]?.slot.id
    const slot = allItems.find(item => item.type === 'slot' && item.id === targetSlot && item.sessions.some(session => session.id === id))
    if (slot?.type !== 'slot') return
    const poster = slot.format === 'poster'
    const target = document.getElementById(poster ? programmePosterSlotAnchor(event.id, slot.id) : programmeSessionAnchor(event.id, id, slot.id))
    target?.scrollIntoView({ block: 'center', inline: 'nearest' })
    target?.focus({ preventScroll: true })
    if (poster) selectPosterSlot({ slotId: slot.id, sessionIds: slot.sessions.map(session => session.id), focusSessionId: id })
  })

  useEffect(() => {
    if (!focusSession || choosing || bookingResult) return
    revealLinkedSession(focusSession, focusSlot)
  }, [event.id, focusSession, focusSlot, choosing, bookingResult])

  useEffect(() => {
    if (choosing) {
      if (targetChoice) revealSlot(event.id, targetChoice, true)
      else {
        const heading = document.getElementById('programme-booking-heading')
        heading?.scrollIntoView({ block: 'nearest' })
        heading?.focus({ preventScroll: true })
      }
    } else if (returnTo.current) {
      const source = document.getElementById(returnTo.current)
      const trigger = source?.querySelector<HTMLButtonElement>('.forum-manage-booking, .forum-poster-card-button') ??
        document.getElementById('programme-status-heading')
      trigger?.focus()
      returnTo.current = null
    }
  }, [event.id, choosing, selectedId, targetChoice])

  useLayoutEffect(() => {
    if (!bookingResult || agendaView) return
    setQuery('')
    setFormat('all')
    const frame = requestAnimationFrame(() => revealSlot(event.id, bookingResult.slotId))
    return () => cancelAnimationFrame(frame)
  }, [event.id, agendaView, bookingResult])

  if (agendaView && !actor) return <button type="button" className="forum-button" onClick={identify}>Sign in to see your agenda</button>

  return (
    <section aria-label={agendaView ? 'My agenda' : 'Programme'}>
      {!agendaView && (choosing ? <BookingHeader {...{ selected, current, noSlots, releaseSlot, requestSlots }} staleTarget={targetUnavailable}
        exitBooking={() => {
          returnTo.current = targetId ? programmeSlotAnchor(event.id, targetId) : 'programme-status-heading'
          exitBooking()
        }} /> : <ProgrammeStatus {...{ event, actor, now, editionDiscussion }} canChooseSlot={openSlots.size > 0} />)}
      {agendaVenue && (
        <div className="forum-programme-actions">
          <JoinConference url={agendaVenue} />
        </div>
      )}
      {!choosing && conflicting.length > 0 && <p className="forum-inline-alert" role="status">
        <Icon name="warning" size={18} />
        <span><strong>Overlapping sessions in your agenda</strong>{agendaView && ` · ${conflicting.map(session => session.title).join(' · ')}`}</span>
      </p>}
      {agendaView && personalSlots.length === 0 && savedProposals.length === 0 && <p className="forum-empty">Your agenda is empty for this edition.</p>}
      {!agendaView && !choosing && allItems.length > 0 && (
        <div className="forum-filter-fields forum-programme-filters">
          <label>
            <span className="forum-sr-only">Search sessions</span>
            <input type="search" placeholder="Search sessions" value={query} onChange={change => setQuery(change.currentTarget.value)} />
          </label>
          <div className="forum-programme-formats" role="group" aria-label="Filter by session format">
            <button type="button" aria-pressed={format === 'all'} onClick={() => setFormat('all')}>All</button>
            {formats.map(value => <button key={value} type="button" data-category={value} aria-pressed={format === value}
              onClick={() => setFormat(value)}>{categoryName(value)}</button>)}
          </div>
        </div>
      )}
      {days.map(day => (
        <section className="forum-programme-day" key={day.date} aria-labelledby={`programme-day-${day.date}`}>
          <h2 id={`programme-day-${day.date}`}>{formatDate(new Date(day.boundaries[0]).toISOString(), zone)}</h2>
          <Schedule day={day} {...{ zone, event, actor, profiles, selectSession, selectPosterSlot, bookSlot, chooseSlot, toggleInterest,
            selected, movingSessionId, choices, choosing, openSlots, bookingResult, setSwap, now, manageableIds }}
            agenda={agendaView} searching={!choosing && Boolean(needle)} targetSlotId={targetId} />
        </section>
      ))}
      {!agendaView && !choosing && allItems.length > 0 && days.length === 0 && <p className="forum-empty">No scheduled sessions match these filters.</p>}
      {requestAfterTimetable && <div className="forum-programme-request">
        <RequestSlotAction onClick={() => requestSlots(selectedId)} />
      </div>}
      {savedProposals.length > 0 && <SavedProposals sessions={savedProposals} {...{ actor, selectSession, toggleInterest }} />}
    </section>
  )
}
