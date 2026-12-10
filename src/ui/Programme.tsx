import { useState } from 'react'
import { mainRoom } from '../core/actions'
import { formats } from '../core/model'
import type { ForumEvent, GlobalBlock, Interval, Profile, Room, Session, Slot } from '../core/model'
import { conferenceTimeZone, formatDate, formatTime, overlaps, resolveWallTime, wallTime } from '../core/time'
import { Icon } from './Icon'
import type { ForumPanelProps } from './props'

type ScheduleItem = Interval & (
  | { kind: 'session'; session: Session; slot: Slot; room?: Room }
  | { kind: 'block'; block: GlobalBlock }
  | { kind: 'slot'; slot: Slot; room?: Room; open: number }
)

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

function endOf(interval: Interval, zone: string) {
  const nextDay = dayOf(interval.start, zone) !== dayOf(interval.end, zone)
  return `${nextDay ? `${formatDate(interval.end, zone)} ` : ''}${displayTime(interval.end, zone)}`
}

export function creditedSpeakers(session: Session, profiles: Profile[]) {
  return [...new Set([session.ownerId, ...session.speakers])]
    .map(id => profiles.find(profile => profile.id === id)?.name ?? id)
}

export function RoomLabel({ room, live }: { room?: Pick<Room, 'name' | 'destination'>; live: boolean }) {
  if (!room) return null
  return <span className="forum-room">{room.name}{live && room.destination && ` · ${room.destination}`}</span>
}

function scheduledItems(event: ForumEvent) {
  const items: ScheduleItem[] = event.published.blocks.map(block => ({ ...block, kind: 'block', block }))
  for (const booking of event.bookings) {
    const slot = event.published.slots.find(item => item.id === booking.slotId)
    const session = event.sessions.find(item => item.id === booking.sessionId)
    if (slot && session) items.push({
      ...slot, kind: 'session', slot, session, room: event.rooms.find(room => room.id === slot.roomId),
    })
  }
  if (event.phase === 'booking' || event.phase === 'extension') {
    for (const slot of event.published.slots) {
      const open = slot.capacity - event.bookings.filter(booking => booking.slotId === slot.id).length
      if (open > 0) items.push({
        ...slot, kind: 'slot', slot, open, room: event.rooms.find(room => room.id === slot.roomId),
      })
    }
  }
  return items.sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || Date.parse(a.end) - Date.parse(b.end))
}

interface ProgrammeProps extends ForumPanelProps {
  selectSession: (id: string) => void
  submit: () => void
  identify: () => void
}

function Schedule({ items, zone, event, actor, profiles, selectSession, toggleInterest }: Pick<ProgrammeProps, 'zone' | 'event' | 'actor' | 'profiles' | 'selectSession'> & {
  items: ScheduleItem[]
  toggleInterest: (id: string) => void
}) {
  const plenaryRoom = mainRoom(event) ?? { name: 'Main stage', destination: '' }
  const groups = new Map<string, ScheduleItem[]>()
  for (const item of items) {
    const instant = new Date(item.start).toISOString()
    const group = groups.get(instant) ?? []
    group.push(item)
    groups.set(instant, group)
  }
  return (
    <div className="forum-schedule">
      {[...groups].map(([start, entries]) => {
        const sameEnd = entries.every(entry => Date.parse(entry.end) === Date.parse(entries[0].end))
        return (
          <div key={start} className="forum-time-row">
            <div className="forum-time">
              <time dateTime={start}>{displayTime(start, zone)}</time>
              {sameEnd && <span>to {endOf(entries[0], zone)}</span>}
            </div>
            <div className="forum-time-entries">
              {entries.map(item => {
                const end = !sameEnd && <span>Ends {endOf(item, zone)}</span>
                if (item.kind === 'block') return <article key={item.block.id} className="forum-schedule-item">
                  <div>
                    <h3>{item.block.title}</h3>
                    <div className="forum-session-meta">
                      {item.block.kind !== 'break' && <span>{label(item.block.kind)}</span>}
                      {end}
                    </div>
                  </div>
                  {item.block.kind !== 'break' && <RoomLabel room={plenaryRoom} live={event.phase === 'live'} />}
                </article>
                if (item.kind === 'slot') return <article key={item.slot.id} className="forum-schedule-item open-slot">
                  <div>
                    <h3>{item.slot.format === 'poster' ? `${item.open} open poster ${item.open === 1 ? 'spot' : 'spots'}` : `Open ${item.slot.format} slot`}</h3>
                    {end && <div className="forum-session-meta">{end}</div>}
                  </div>
                  <RoomLabel room={item.room} live={false} />
                </article>
                const { session, room } = item
                const speakers = creditedSpeakers(session, profiles)
                const interested = Boolean(actor && session.interested.includes(actor.id))
                return (
                  <article key={session.id} className="forum-schedule-item">
                    <div>
                      <h3><button type="button" className="forum-session-title" onClick={() => selectSession(session.id)}>{session.title}</button></h3>
                      <div className="forum-session-meta">
                        <span>{label(session.format)}</span>
                        {speakers.length > 0 && <span>{speakers.join(', ')}</span>}
                        {end}
                      </div>
                    </div>
                    <div className="forum-session-actions">
                      <RoomLabel room={room} live={event.phase === 'live'} />
                      {event.phase !== 'live' && <button type="button" className="forum-bookmark forum-icon-button" title={interested ? 'Remove from my agenda' : 'Add to my agenda'}
                        aria-label={`Save to my agenda: ${session.title}`} aria-pressed={interested} onClick={() => toggleInterest(session.id)}>
                        <Icon name="bookmark" size={18} />
                      </button>}
                    </div>
                  </article>
                )
              })}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function Programme({ event, actor, profiles, zone, dispatch, selectSession, submit, identify }: ProgrammeProps) {
  const [chosenInstant, setChosenInstant] = useState('')
  const [format, setFormat] = useState('all')
  const [query, setQuery] = useState('')
  const [showAgenda, setAgendaView] = useState(false)
  const agendaView = showAgenda && Boolean(actor)
  const allItems = scheduledItems(event)
  const sessionIds = new Set(event.bookings.map(booking => booking.sessionId))
  const unscheduled = event.sessions.filter(session => !sessionIds.has(session.id))
  const interestedIds = new Set(actor ? event.sessions.filter(session => session.interested.includes(actor.id)).map(session => session.id) : [])
  const agenda = allItems.filter((item): item is Extract<ScheduleItem, { kind: 'session' }> =>
    item.kind === 'session' && interestedIds.has(item.session.id))
  const conflicting = agenda.filter(item => agenda.some(other => other.session.id !== item.session.id && overlaps(item, other)))
  const source = agendaView
    ? allItems.filter(item => item.kind === 'block' || (item.kind === 'session' && interestedIds.has(item.session.id)))
    : allItems
  const dates = new Map<string, string>()
  for (const item of source) {
    const day = dayOf(item.start, zone)
    if (!dates.has(day)) dates.set(day, item.start)
  }
  const chosenDate = chosenInstant ? dayOf(chosenInstant, zone) : ''
  const activeDate = dates.has(chosenDate) ? chosenDate : dates.keys().next().value
  const needle = query.trim().toLowerCase()
  const matches = (session: Session) => (format === 'all' || session.format === format) &&
    [session.title, session.description, ...creditedSpeakers(session, profiles)]
      .some(value => value.toLowerCase().includes(needle))
  const visibleItems = source.filter(item => {
    if (dayOf(item.start, zone) !== activeDate) return false
    if (agendaView) return true
    if (item.kind === 'block') return format === 'all' && item.block.title.toLowerCase().includes(needle)
    if (item.kind === 'slot') return !needle && (format === 'all' || format === item.slot.format)
    return matches(item.session)
  })
  const visibleUnscheduled = agendaView ? unscheduled.filter(session => interestedIds.has(session.id)) : unscheduled.filter(matches)
  const canSearch = !agendaView && (allItems.length > 0 || unscheduled.length > 0)
  const onlyDay = dates.size === 1 ? dates.values().next().value : undefined

  function toggleInterest(id: string) {
    if (actor) void dispatch({ type: 'interest', sessionId: id })
    else identify()
  }

  return (
    <section aria-label={agendaView ? 'My agenda' : 'Programme'}>
      <div className="forum-programme-actions">
        {actor && <div className="forum-view" aria-label="Programme view" role="group">
          <button type="button" aria-pressed={!agendaView} onClick={() => setAgendaView(false)}>All sessions</button>
          <button type="button" aria-pressed={agendaView} onClick={() => setAgendaView(true)}>My agenda</button>
        </div>}
        {event.phase === 'live'
          ? event.meetingUrl && <a className="forum-button primary" href={event.meetingUrl} target="_blank" rel="noreferrer">Join conference</a>
          : <button type="button" className="forum-button primary" onClick={submit}>Propose a session</button>}
      </div>
      {conflicting.length > 0 && <p className="forum-inline-alert" role="status">
        <Icon name="warning" size={18} />
        <span><strong>Overlapping sessions in your agenda</strong>{agendaView && ` · ${conflicting.map(item => item.session.title).join(' · ')}`}</span>
      </p>}
      {agendaView && interestedIds.size === 0 && <p className="forum-empty">Your agenda has no saved sessions.</p>}
      {(dates.size > 0 || canSearch) && <div className="forum-filters">
        {dates.size > 1 ? <div className="forum-dates" aria-label="Programme day" role="group">
          {[...dates].map(([date, instant]) => <button key={date} type="button" aria-pressed={activeDate === date} onClick={() => setChosenInstant(instant)}>
            {formatDate(instant, zone)}
          </button>)}
        </div> : onlyDay && <h2>{formatDate(onlyDay, zone)}</h2>}
        {canSearch && <div className="forum-filter-fields">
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
      </div>}
      {visibleItems.length > 0
        ? <>
          {dates.size > 1 && <h2 className="forum-sr-only">Schedule</h2>}
          <Schedule items={visibleItems} zone={zone} event={event} actor={actor} profiles={profiles} selectSession={selectSession} toggleInterest={toggleInterest} />
        </>
        : !agendaView && <p className="forum-empty">{dates.size ? 'No scheduled sessions match these filters.' : 'The programme has yet to be published.'}</p>}
      {visibleUnscheduled.length > 0 && (
        <section className="forum-unscheduled" aria-labelledby="unscheduled-heading">
          <h2 id="unscheduled-heading">{agendaView ? 'Saved proposals' : 'Unscheduled sessions'}</h2>
          <ul className="forum-proposal-list">
            {visibleUnscheduled.map(session => (
              <li key={session.id}>
                <button type="button" className="forum-session-title" onClick={() => selectSession(session.id)}>{session.title}</button>
                <div className="forum-session-meta"><span>{label(session.format)}</span><span>{session.interested.length} interested</span></div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  )
}
