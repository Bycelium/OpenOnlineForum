import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { bookingProblem, mainRoom } from '../core/actions'
import { formats } from '../core/model'
import type { ForumEvent, Interval, Phase, Profile, Room, Session } from '../core/model'
import { conferenceTimeZone, formatDate, formatTime, overlaps, resolveWallTime, wallTime } from '../core/time'
import { CategoryLabel } from './CategoryLabel'
import { Icon } from './Icon'
import type { PosterSlotSelection } from './PosterSlot'
import { programmeDays, scheduledItems } from './programmeSchedule'
import type { ProgrammeDay, ScheduleItem } from './programmeSchedule'
import type { ForumPanelProps } from './props'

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

export function programmeSessionAnchor(eventId: string, sessionId: string) {
  return `programme/${encodeURIComponent(eventId)}/${encodeURIComponent(sessionId)}`
}

export function programmePosterSlotAnchor(eventId: string, slotId: string) {
  return `poster-slot/${encodeURIComponent(eventId)}/${encodeURIComponent(slotId)}`
}

function endOf(interval: Interval, zone: string) {
  const nextDay = dayOf(interval.start, zone) !== dayOf(interval.end, zone)
  return `${nextDay ? `${formatDate(interval.end, zone)} ` : ''}${displayTime(interval.end, zone)}`
}

export function creditedSpeakers(session: Session, profiles: Profile[]) {
  return [...new Set([session.ownerId, ...session.speakers])]
    .map(id => profiles.find(profile => profile.id === id)?.name ?? id)
}

export function distinctDestination(room?: Pick<Room, 'name' | 'destination'>) {
  const destination = room?.destination.trim()
  return destination && destination.toLowerCase() !== room?.name.trim().toLowerCase() ? destination : ''
}

export function RoomLabel({ room, live }: { room?: Pick<Room, 'name' | 'destination'>; live: boolean }) {
  if (!room) return null
  const destination = live && distinctDestination(room)
  return <span className="forum-room">{room.name}{destination && ` · ${destination}`}</span>
}

interface ProgrammeProps extends Omit<ForumPanelProps, 'dispatch'> {
  selectSession: (id: string) => void
  selectPosterSlot: (selection: PosterSlotSelection) => void
  bookSlot: (slotId: string, sessionIds: string[]) => void
  toggleInterest: (id: string) => void
  agenda?: boolean
  forumSessions?: Session[]
  focusSession?: string | null
}

const programmeStatus: Record<Phase, { title: string; summary: string }> = {
  gathering: {
    title: 'Gathering proposals and availability',
    summary: 'Review the proposed periods and mark when you can attend. Organizers use responses to plan the programme.',
  },
  planning: {
    title: 'Programme in planning',
    summary: 'Organizers are using availability to draft the programme. Publishing confirms dates and opens booking.',
  },
  booking: {
    title: 'Programme published · Booking open',
    summary: 'Session owners can claim or move slots in the published timetable. Booking closes when organizers open the conference.',
  },
  extension: {
    title: 'Capacity round in progress',
    summary: 'Organizers are planning more slots. Booking remains open in the published programme while the next round is drafted.',
  },
  live: {
    title: 'Live programme · Booking closed',
    summary: 'The timetable is frozen. Find sessions and their room destinations below.',
  },
}

function JoinConference({ url }: { url: string }) {
  return <a className="forum-button primary" href={url} target="_blank" rel="noreferrer">Join conference</a>
}

function ProgrammeStatus({ event, actor, hasUnplannedProposals }: {
  event: ForumEvent
  actor: Profile | null
  hasUnplannedProposals: boolean
}) {
  const { phase } = event
  const { title, summary } = programmeStatus[phase]
  const awaitingDates = phase === 'gathering' && event.windows.length === 0
  const canOrganize = actor && event.organizerIds.includes(actor.id)
  const editing = phase === 'planning' || phase === 'extension'
  const booking = phase === 'booking' || phase === 'extension'

  let action
  if (canOrganize && editing) action = <a className="forum-button" href="#organizer">Open programme editor</a>
  else if (awaitingDates) action = canOrganize ? <a className="forum-button" href="#organizer">Propose dates</a> : <a className="forum-button" href="#">Browse sessions</a>
  else if (phase === 'gathering' || phase === 'planning') action = <a className="forum-button" href="#availability">View proposed periods</a>
  else if (booking && hasUnplannedProposals) action = <a className="forum-button" href="#">Browse sessions</a>
  else if (phase === 'live' && event.meetingUrl) action = <JoinConference url={event.meetingUrl} />

  return (
    <header className="forum-programme-status">
      <div>
        <h2>{title}</h2>
        <p>{awaitingDates ? 'Organizers will propose dates. Authors can add sessions to this edition from the forum backlog.' : summary}</p>
      </div>
      {action}
    </header>
  )
}

function Schedule({ day, zone, event, actor, profiles, selectSession, selectPosterSlot, bookSlot, proposals, toggleInterest, agenda, searching }: Pick<ProgrammeProps,
  'zone' | 'event' | 'actor' | 'profiles' | 'selectSession' | 'selectPosterSlot' | 'bookSlot' | 'agenda'> & {
  day: ProgrammeDay
  proposals: Session[]
  searching: boolean
  toggleInterest: (id: string) => void
}) {
  const { rooms, boundaries, entries } = day
  const scrollRef = useRef<HTMLDivElement>(null)
  const [hasMoreRooms, setHasMoreRooms] = useState(false)
  const live = event.phase === 'live'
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
                <div className="forum-session-meta">
                  <CategoryLabel category={item.kind} />
                  <span>{timing}</span>
                  {item.kind !== 'break' && <RoomLabel room={plenaryRoom} live={live} />}
                </div>
              </div>
            </article>
          )

          const column = rooms.indexOf(item.roomId)
          const room = event.rooms.find(room => room.id === item.roomId)
          const destination = live && distinctDestination(room)
          const timeId = `programme-time-${day.date}-${encodeURIComponent(key)}`
          const context = `programme-room-${day.date}-${column} ${timeId}`
          const poster = item.format === 'poster'
          const candidates = item.open ? proposals.filter(session => session.format === item.format &&
            !bookingProblem(event, actor?.id ?? null, session.id, item.id)) : []
          const posterCount = `${item.sessions.length} ${agenda ? 'saved ' : searching ? 'matching ' : ''}${item.sessions.length === 1 ? 'poster' : 'posters'}`
          return (
            <div key={key} className="forum-schedule-item forum-schedule-slot" data-category={item.format}
              style={{ gridRow: row, gridColumn: column + 2 }}>
              <div id={timeId} className="forum-slot-time">{timing}{destination && ` · ${destination}`}</div>
              {poster && (item.sessions.length > 0
                ? <h3 className="forum-schedule-session"><button type="button" className="forum-session-title"
                  id={continued ? undefined : programmePosterSlotAnchor(event.id, item.id)}
                  aria-haspopup="dialog" aria-describedby={context}
                  onClick={() => selectPosterSlot({ slotId: item.id, sessionIds: item.sessions.map(session => session.id) })}>{posterCount}</button></h3>
                : <h3 className="forum-schedule-session">{posterCount}</h3>)}
              {!poster && item.sessions.map(session => {
                const speakers = creditedSpeakers(session, profiles)
                const interested = Boolean(actor && session.interested.includes(actor.id))
                const anchor = !agenda && !continued ? programmeSessionAnchor(event.id, session.id) : undefined
                return (
                  <article key={session.id} className="forum-schedule-session" aria-label={session.title} aria-describedby={context}
                    id={anchor} tabIndex={anchor ? -1 : undefined}>
                    <h3><button type="button" className="forum-session-title" onClick={() => selectSession(session.id)}>{session.title}</button></h3>
                    <div className="forum-schedule-session-details">
                      <div className="forum-session-meta">
                        <CategoryLabel category={session.format} />
                        {speakers.length > 0 && <span>{speakers.join(', ')}</span>}
                      </div>
                      {!live && <button type="button" className="forum-bookmark forum-icon-button" title={interested ? 'Remove from my agenda' : 'Add to my agenda'}
                        aria-label={`Save to my agenda: ${session.title}`} aria-pressed={interested} onClick={() => toggleInterest(session.id)}>
                        <Icon name="bookmark" size={18} />
                      </button>}
                    </div>
                  </article>
                )
              })}
              {item.open > 0 && <div className="forum-open-slot">
                <h3 aria-describedby={context}>
                  {poster ? `${item.open} open poster ${item.open === 1 ? 'spot' : 'spots'}` : `Open ${item.format} slot`}
                </h3>
                {candidates.length > 0 && <button type="button" className="forum-button forum-book-slot" aria-haspopup="dialog"
                  aria-describedby={context} onClick={() => bookSlot(item.id, candidates.map(session => session.id))}>Book this slot</button>}
              </div>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function SavedProposals({ sessions, selectSession }: { sessions: Session[]; selectSession: (id: string) => void }) {
  return (
    <section className="forum-unscheduled" aria-labelledby="unscheduled-heading">
      <h2 id="unscheduled-heading">Saved proposals</h2>
      <ul className="forum-proposal-list">
        {sessions.map(session => (
          <li key={session.id}>
            <button type="button" className="forum-session-title" onClick={() => selectSession(session.id)}>{session.title}</button>
            <div className="forum-session-meta"><CategoryLabel category={session.format} /><span>{session.interested.length} interested</span></div>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function Programme({ event, actor, profiles, zone, selectSession, selectPosterSlot, bookSlot, toggleInterest, agenda: agendaView, forumSessions, focusSession }: ProgrammeProps) {
  const [format, setFormat] = useState('all')
  const [query, setQuery] = useState('')
  const allItems = scheduledItems(event)
  const booked = allItems.flatMap(item => item.type === 'slot' ? item.sessions.map(session => ({ session, slot: item })) : [])
  const scheduledSessionIds = new Set(booked.map(({ session }) => session.id))
  const ownedProposals = !agendaView && actor ? event.sessions.filter(session => session.ownerId === actor.id &&
    !scheduledSessionIds.has(session.id)) : []
  const savedSessions = actor ? (forumSessions ?? event.sessions).filter(session => session.interested.includes(actor.id)) : []
  const interestedIds = new Set(savedSessions.map(session => session.id))
  const agenda = booked.filter(({ session }) => interestedIds.has(session.id))
  const conflicting = agenda.filter(item => agenda.some(other => other.slot.id !== item.slot.id && overlaps(item.slot, other.slot)))
  const needle = query.trim().toLowerCase()
  const matches = (session: Session) => (format === 'all' || session.format === format) &&
    [session.title, session.description, ...creditedSpeakers(session, profiles)]
      .some(value => value.toLowerCase().includes(needle))
  const visibleItems = allItems.flatMap((item): ScheduleItem[] => {
    if (item.type === 'block') return agendaView || (format === 'all' && item.title.toLowerCase().includes(needle)) ? [item] : []
    const sessions = item.sessions.filter(session => agendaView ? interestedIds.has(session.id) : matches(session))
    const open = !agendaView && !needle && (format === 'all' || format === item.format) ? item.open : 0
    return sessions.length || open ? [{ ...item, sessions, open }] : []
  })
  const days = programmeDays(visibleItems, event.rooms.map(room => room.id), zone)
  const savedProposals = agendaView ? savedSessions.filter(session => !scheduledSessionIds.has(session.id)) : []

  const openLinkedPoster = useEffectEvent((id: string) => {
    const slot = booked.find(({ session }) => session.id === id)?.slot
    if (!slot || slot.format !== 'poster') return false
    const trigger = document.getElementById(programmePosterSlotAnchor(event.id, slot.id))
    trigger?.scrollIntoView({ block: 'center', inline: 'nearest' })
    trigger?.focus({ preventScroll: true })
    selectPosterSlot({ slotId: slot.id, sessionIds: slot.sessions.map(session => session.id), focusSessionId: id })
    return true
  })

  useEffect(() => {
    if (!focusSession) return
    if (openLinkedPoster(focusSession)) return
    const target = document.getElementById(programmeSessionAnchor(event.id, focusSession))
    target?.scrollIntoView({ block: 'center', inline: 'nearest' })
    target?.focus({ preventScroll: true })
  }, [event.id, focusSession])

  if (agendaView && !actor) return <p className="forum-empty">Choose a demo profile to see your agenda.</p>

  return (
    <section aria-label={agendaView ? 'My agenda' : 'Programme'}>
      {!agendaView && <ProgrammeStatus event={event} actor={actor} hasUnplannedProposals={ownedProposals.length > 0} />}
      {agendaView && event.phase === 'live' && event.meetingUrl && (
        <div className="forum-programme-actions">
          <JoinConference url={event.meetingUrl} />
        </div>
      )}
      {conflicting.length > 0 && <p className="forum-inline-alert" role="status">
        <Icon name="warning" size={18} />
        <span><strong>Overlapping sessions in your agenda</strong>{agendaView && ` · ${conflicting.map(item => item.session.title).join(' · ')}`}</span>
      </p>}
      {agendaView && interestedIds.size === 0 && <p className="forum-empty">Your agenda has no saved sessions.</p>}
      {!agendaView && allItems.length > 0 && (
        <div className="forum-filter-fields forum-programme-filters">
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
        </div>
      )}
      {days.map(day => (
        <section className="forum-programme-day" key={day.date} aria-labelledby={`programme-day-${day.date}`}>
          <h2 id={`programme-day-${day.date}`}>{formatDate(new Date(day.boundaries[0]).toISOString(), zone)}</h2>
          <Schedule day={day} zone={zone} event={event} actor={actor} profiles={profiles}
            {...{ selectSession, selectPosterSlot, bookSlot, toggleInterest }} proposals={ownedProposals} agenda={agendaView} searching={Boolean(needle)} />
        </section>
      ))}
      {!agendaView && allItems.length > 0 && days.length === 0 && <p className="forum-empty">No scheduled sessions match these filters.</p>}
      {savedProposals.length > 0 && <SavedProposals sessions={savedProposals} selectSession={selectSession} />}
    </section>
  )
}
