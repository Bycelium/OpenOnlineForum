import { useState } from 'react'
import { mainRoom } from '../core/actions'
import { formats } from '../core/model'
import type { ForumEvent, GlobalBlock, Interval, Profile, Room, Session, Slot } from '../core/model'
import { formatDate, formatTime, overlaps, resolveWallTime, wallTime } from '../core/time'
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

export function displayTime(instant: string, zone: string) {
  const clock = formatTime(instant, zone)
  if (resolveWallTime(wallTime(instant, zone), zone).length < 2) return clock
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
  return (
    <span className="forum-room">
      <Icon name="location" size={14} />
      <span>{room.name}{live && room.destination && ` · ${room.destination}`}</span>
    </span>
  )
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
  showAvailability: () => void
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
      <div className="forum-schedule-heading"><span>Time</span><span>Session</span></div>
      {[...groups].map(([start, entries]) => (
        <div key={start} className="forum-time-row">
          <div className="forum-time">
            <time dateTime={start}>{displayTime(start, zone)}</time>
            {entries.every(entry => Date.parse(entry.end) === Date.parse(entries[0].end)) && (
              <small>to {endOf(entries[0], zone)}</small>
            )}
          </div>
          <div className="forum-time-entries">
            {entries.map(item => {
              if (item.kind === 'block') return <article key={item.block.id} className="forum-schedule-item block">
                <div><h3>{item.block.title}</h3><div className="forum-session-meta"><span className="forum-format block">{label(item.block.kind)}</span><span>All participants</span></div></div>
                {item.block.kind !== 'break' && <RoomLabel room={plenaryRoom} live={event.phase === 'live'} />}
              </article>
              if (item.kind === 'slot') return <article key={item.slot.id} className="forum-schedule-item open-slot">
                <div>
                  <h3>{item.slot.format === 'poster' ? `${item.open} open poster ${item.open === 1 ? 'spot' : 'spots'}` : `Open ${item.slot.format} slot`}</h3>
                  <div className="forum-session-meta">
                    <span className={`forum-format ${item.slot.format}`}>{label(item.slot.format)}</span>
                    {entries.some(entry => Date.parse(entry.end) !== Date.parse(item.end)) && <span>Ends {endOf(item, zone)}</span>}
                  </div>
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
                      <span className={`forum-format ${session.format}`}>{label(session.format)}</span>
                      {speakers.length > 0 && <span>{speakers.join(', ')}</span>}
                      {entries.some(entry => Date.parse(entry.end) !== Date.parse(item.end)) && <span>Ends {endOf(item, zone)}</span>}
                    </div>
                  </div>
                  <div className="forum-session-actions">
                    <RoomLabel room={room} live={event.phase === 'live'} />
                    {event.phase !== 'live' && <button type="button" className="forum-bookmark" title={interested ? 'Remove from my agenda' : 'Add to my agenda'}
                      aria-label={`${interested ? 'Remove from' : 'Add to'} my agenda: ${session.title}`} aria-pressed={interested} onClick={() => toggleInterest(session.id)}>
                      <Icon name="bookmark" size={16} />
                    </button>}
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      ))}
    </div>
  )
}

export function Programme({ event, actor, profiles, zone, dispatch, selectSession, submit, identify, showAvailability }: ProgrammeProps) {
  const [chosenInstant, setChosenInstant] = useState('')
  const [format, setFormat] = useState('all')
  const [query, setQuery] = useState('')
  const [showAgenda, setAgendaView] = useState(false)
  const agendaView = showAgenda && Boolean(actor)
  const allItems = scheduledItems(event)
  const sessionIds = new Set(event.bookings.map(booking => booking.sessionId))
  const unscheduled = event.sessions.filter(session => !sessionIds.has(session.id))
  const interested = actor ? event.sessions.filter(session => session.interested.includes(actor.id)) : []
  const agenda = allItems.filter((item): item is Extract<ScheduleItem, { kind: 'session' }> =>
    item.kind === 'session' && interested.includes(item.session))
  const unscheduledAgenda = unscheduled.filter(session => interested.includes(session))
  const conflicting = agenda.filter(item => agenda.some(other => other.session.id !== item.session.id && overlaps(item, other)))
  const source = agendaView
    ? allItems.filter(item => item.kind === 'block' || (item.kind === 'session' && interested.includes(item.session)))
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
  const visibleUnscheduled = agendaView ? unscheduledAgenda : unscheduled.filter(matches)
  const mayPropose = event.phase !== 'live'

  function toggleInterest(id: string) {
    if (actor) void dispatch({ type: 'interest', sessionId: id })
    else identify()
  }

  return (
    <div className="forum-layout">
      <section aria-labelledby="programme-heading">
        <header className="forum-section-header">
          <div>
            <h2 id="programme-heading">{agendaView ? 'My agenda' : 'Programme'}</h2>
            <p>{agendaView ? 'Saved sessions and shared programme blocks.' : event.phase === 'live' ? 'Browse sessions and find your room.' : 'Browse sessions and build your own agenda.'}</p>
          </div>
          {agendaView
            ? <button type="button" className="forum-button" onClick={() => setAgendaView(false)}>View programme</button>
            : mayPropose && <button type="button" className="forum-button primary" onClick={actor ? submit : identify}><Icon name="plus" size={17} /> Propose a session</button>}
        </header>
        {dates.size > 0 || unscheduled.length > 0 ? (
          <>
            <div className="forum-filters">
              <div className="forum-dates" aria-label="Programme day" role="group">
                {[...dates].map(([date, instant]) => <button key={date} type="button" aria-pressed={activeDate === date} onClick={() => setChosenInstant(instant)}>
                  {formatDate(instant, zone)}
                </button>)}
              </div>
              {!agendaView && <div className="forum-filter-fields">
                <label className="forum-search">
                  <Icon name="search" size={15} />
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
            </div>
            {event.phase === 'live' && event.meetingUrl && <p className="forum-join"><a className="forum-button" href={event.meetingUrl} target="_blank" rel="noreferrer">Join conference <Icon name="external" size={16} /></a></p>}
            {agendaView && conflicting.length > 0 && <p className="forum-inline-alert forum-agenda-alert" role="status"><Icon name="warning" size={16} /> Your agenda includes overlapping sessions. {conflicting.map(item => item.session.title).join(' · ')}</p>}
            {visibleItems.length > 0
              ? <Schedule items={visibleItems} zone={zone} event={event} actor={actor} profiles={profiles} selectSession={selectSession} toggleInterest={toggleInterest} />
              : <div className="forum-empty">{dates.size ? 'No sessions match these filters.' : 'The programme has yet to be published. You can browse proposed sessions.'}</div>}
            {visibleUnscheduled.length > 0 && (agendaView || needle || format !== 'all' || dates.size === 0) && (
              <section className="forum-unscheduled">
                <h3>{agendaView ? 'Saved proposals' : 'Unscheduled sessions'}</h3>
                <ul className="forum-proposal-list">
                  {visibleUnscheduled.map(session => <Proposal key={session.id} session={session} select={selectSession} />)}
                </ul>
              </section>
            )}
          </>
        ) : <div className="forum-empty"><p>The programme has yet to be published.</p><button className="forum-button" onClick={showAvailability}>View availability <Icon name="arrow" size={16} /></button></div>}
      </section>
      <aside className="forum-aside" aria-labelledby="your-forum-heading">
        <h2 id="your-forum-heading">Your forum</h2>
        <section className="forum-aside-card">
          <h3><Icon name="bookmark" size={19} /> My agenda</h3>
          {agenda.length > 0 && <ul className="forum-agenda-list">{agenda.slice(0, 4).map(item => (
            <li key={item.session.id}>
              <time dateTime={item.start}>{formatDate(item.start, zone)} · {timeRange(item, zone)}</time>
              <button className="forum-session-title" type="button" onClick={() => selectSession(item.session.id)}>{item.session.title}</button>
              <RoomLabel room={item.room} live={event.phase === 'live'} />
            </li>
          ))}</ul>}
          {conflicting.length > 0 && <p className="forum-inline-alert" role="status"><Icon name="warning" size={15} /> Overlapping sessions in your agenda</p>}
          {actor ? (
            <>
              {interested.length === 0 && <p>{event.phase === 'live' ? 'Your agenda is empty.' : 'Save sessions with the bookmark icon.'}</p>}
              {unscheduledAgenda.length > 0 && <p>{unscheduledAgenda.length} saved {unscheduledAgenda.length === 1 ? 'proposal' : 'proposals'} awaiting a time.</p>}
              {interested.length > 0 && !agendaView && <button type="button" className="forum-button" onClick={() => setAgendaView(true)}>View my agenda <Icon name="arrow" size={15} /></button>}
            </>
          ) : <><p>Choose a profile or create an identity to save sessions.</p><button type="button" className="forum-button" onClick={identify}>Create a local identity</button></>}
        </section>
        {unscheduled.length > 0 && <section className="forum-aside-card">
          <h3><Icon name="discussion" size={19} /> Unscheduled sessions</h3>
          <ul className="forum-proposal-list">{unscheduled.map(session => <Proposal key={session.id} session={session} select={selectSession} />)}</ul>
        </section>}
        {(event.phase === 'gathering' || event.phase === 'planning') && <section className="forum-aside-card">
          <h3><Icon name="calendar" size={19} /> Availability</h3>
          <p>Help choose event times by marking the windows you can attend.</p>
          <button type="button" className="forum-button" onClick={showAvailability}>View proposed windows <Icon name="arrow" size={15} /></button>
        </section>}
      </aside>
    </div>
  )
}

function Proposal({ session, select }: { session: Session; select: (id: string) => void }) {
  return (
    <li>
      <button type="button" className="forum-session-title" onClick={() => select(session.id)}>{session.title}</button>
      <small><span className={`forum-format ${session.format}`}>{label(session.format)}</span><span>{session.interested.length} interested</span></small>
    </li>
  )
}
