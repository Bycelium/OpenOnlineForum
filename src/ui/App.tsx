import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useForum } from '../app/useForum'
import type { ForumEvent, Phase, Profile, Session, Slot } from '../core/model'
import { conferenceTimeZone } from '../core/time'
import { Availability } from './Availability'
import { Organizer } from './Organizer'
import { Programme, programmePosterSlotAnchor, programmeSessionAnchor, timeZoneLabel } from './Programme'
import { Icon } from './Icon'
import { PosterSlot } from './PosterSlot'
import type { PosterSlotSelection } from './PosterSlot'
import { Modal, ProfileForm, SessionDetails, SessionForm } from './Session'
import { SessionDirectory, sessionDirectoryAnchor } from './SessionDirectory'
import { SlotBooking } from './SlotBooking'
import type { BookingTarget } from './SlotBooking'
import './forum.css'

const phaseLabels: Record<Phase, string> = {
  gathering: 'Gathering availability',
  planning: 'Programme planning',
  booking: 'Booking open',
  extension: 'Extended booking',
  live: 'Live programme',
}

const pages = {
  sessions: 'Sessions', programme: 'Programme', agenda: 'My agenda', availability: 'Availability', organizer: 'Organizer',
} as const
type Page = keyof typeof pages
type Dialog = { kind: 'profile' | 'submit' } |
  { kind: 'session'; id: string; focus?: 'comments'; posterSlot?: PosterSlotSelection } |
  { kind: 'posters'; selection: PosterSlotSelection } |
  { kind: 'booking'; target: BookingTarget }

function pageHref(page: Page) {
  return page === 'sessions' ? '#' : `#${page}`
}

function readRoute() {
  const url = new URL(location.href)
  const [path, event, session] = url.hash.slice(1).split('/')
  const page: Page = Object.hasOwn(pages, path) ? path as Page : 'sessions'
  const target = page === 'programme' && event && session
  return {
    page,
    eventId: target ? decodeRoutePart(event) : url.searchParams.get('event'),
    sessionId: target ? decodeRoutePart(session) : null,
  }
}

function decodeRoutePart(part: string) {
  try { return decodeURIComponent(part) } catch { return null }
}

function closePicker(button: HTMLButtonElement) {
  const picker = button.closest('details')
  if (!picker) return
  picker.open = false
  picker.querySelector('summary')?.focus()
}

function EventHeading({ event, zone, zoneControl }: { event: ForumEvent; zone: string; zoneControl: ReactNode }) {
  const scheduled = [...event.published.slots, ...event.published.blocks]
  const intervals = scheduled.length ? scheduled : event.windows
  const start = Math.min(...intervals.map(item => Date.parse(item.start)))
  const end = Math.max(...intervals.map(item => Date.parse(item.end)))
  const dates = intervals.length ? new Intl.DateTimeFormat('en-GB', {
    timeZone: zone, day: 'numeric', month: 'long', year: 'numeric',
  }).formatRange(new Date(start), new Date(end)) : null

  return (
    <section className="forum-event-heading" aria-labelledby="event-title">
      <div className="forum-event-content">
        <h1 id="event-title">{event.title}</h1>
        {event.description && <p className="forum-event-description">{event.description}</p>}
        <ul className="forum-event-meta">
          <li className="forum-phase">{phaseLabels[event.phase]}</li>
          {dates && <li>{scheduled.length > 0 ? 'Example dates · ' : 'Proposed dates · '}{dates}</li>}
          <li>{zoneControl ?? timeZoneLabel(zone)}</li>
        </ul>
      </div>
      <svg className="forum-event-art" viewBox="0 0 406 257" preserveAspectRatio="xMaxYMid meet" aria-hidden="true" focusable="false">
        <defs>
          <pattern id="forum-event-grid" width="27" height="27" patternUnits="userSpaceOnUse">
            <path d="M27 0H0v27" fill="none" stroke="#b8d4ed" strokeWidth=".6" opacity=".42" />
          </pattern>
        </defs>
        <path d="M93 0h313v257H93Z" fill="url(#forum-event-grid)" />
        <g fill="none" stroke="#c6def4" strokeWidth=".9">
          <path d="M279 17v224M165 129h228M199 49l160 160M199 209 359 49" opacity=".65" />
          <circle cx="279" cy="129" r="108" opacity=".65" />
          <circle cx="279" cy="129" r="84" opacity=".64" />
          <circle cx="279" cy="129" r="60" opacity=".58" />
          <circle cx="279" cy="129" r="35" opacity=".65" />
          <path d="m279 21 76 32 32 76-32 76-76 32-76-32-32-76 32-76Z" />
          <path d="m279 45 59 143-143-59 143-59-59 143-59-143 143 59-143 59Z" opacity=".72" />
        </g>
        <g fill="#e5f1fc">
          <circle cx="279" cy="129" r="5" />
          <circle cx="279" cy="21" r="2.3" />
          <circle cx="355" cy="53" r="2.3" />
          <circle cx="387" cy="129" r="2.3" />
          <circle cx="355" cy="205" r="2.3" />
          <circle cx="279" cy="237" r="2.3" />
          <circle cx="203" cy="205" r="2.3" />
          <circle cx="171" cy="129" r="2.3" />
          <circle cx="203" cy="53" r="2.3" />
        </g>
      </svg>
    </section>
  )
}

function ProfilePicker({ actor, profiles, signIn, signOut, create }: {
  actor: Profile | null
  profiles: Profile[]
  signIn: (id: string) => void
  signOut: () => void
  create: () => void
}) {
  return (
    <details className="forum-picker forum-profile" name="forum-pickers">
      <summary><span className="forum-control-label">Demo profile</span> {actor?.name ?? 'Guest'}</summary>
      <div className="forum-picker-menu">
        {profiles.map(profile => (
          <button key={profile.id} type="button" aria-current={actor?.id === profile.id ? 'true' : undefined} onClick={event => {
            closePicker(event.currentTarget)
            signIn(profile.id)
          }}>
            <span>{profile.name} <small>{profile.handle}</small></span>
            {actor?.id === profile.id && <Icon name="check" size={16} />}
          </button>
        ))}
        <button type="button" aria-current={actor === null ? 'true' : undefined} onClick={event => {
          closePicker(event.currentTarget)
          signOut()
        }}>
          Browse as guest {actor === null && <Icon name="check" size={16} />}
        </button>
        <button type="button" onClick={event => {
          closePicker(event.currentTarget)
          create()
        }}>Create a local identity</button>
      </div>
    </details>
  )
}

function ForumError({ error, clearError }: { error: string; clearError: () => void }) {
  return (
    <div className="forum-error" role="alert">
      <span>{error}</span>
      <button type="button" className="forum-icon-button" aria-label="Dismiss message" onClick={clearError}><Icon name="close" size={16} /></button>
    </div>
  )
}

export default function App() {
  const [route, setRoute] = useState(readRoute)
  const currentRoute = useRef(route)
  const { page, eventId, sessionId } = route
  const { event, events, profiles, availability, actor, signIn, signOut, createProfile, dispatch, error, clearError } = useForum(eventId)
  const [personalTime, setPersonalTime] = useState(false)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const dialogTrigger = useRef<HTMLElement | null>(null)
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const deviceZone = ['Etc/UTC', 'Etc/GMT', 'GMT'].includes(browserZone) ? conferenceTimeZone : browserZone
  const zone = page !== 'organizer' && personalTime ? deviceZone : conferenceTimeZone
  const focusedSession = dialog?.kind === 'session' ? event.sessions.find(session => session.id === dialog.id) : null

  function openDialog(next: Dialog) {
    if (!dialog) dialogTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    clearError()
    setDialog(next)
  }

  function closeDialog(booking?: { session: Session; slot: Slot }) {
    const trigger = dialogTrigger.current
    dialogTrigger.current = null
    clearError()
    setDialog(null)
    if (!dialog) return
    const anchor = booking && (page === 'sessions' ? sessionDirectoryAnchor(event.id, booking.session.id)
      : booking.slot.format === 'poster' ? programmePosterSlotAnchor(event.id, booking.slot.id)
        : programmeSessionAnchor(event.id, booking.session.id))
    requestAnimationFrame(() => {
      const target = anchor ? document.getElementById(anchor) ?? trigger : trigger
      target?.focus({ preventScroll: !anchor })
    })
  }

  function selectEvent(id: string) {
    const url = new URL(location.href)
    url.searchParams.set('event', id)
    url.hash = ''
    if (url.href !== location.href) history.pushState(null, '', url)
    const next = readRoute()
    currentRoute.current = next
    setRoute(next)
    closeDialog()
  }

  useEffect(() => {
    function followHistory() {
      const next = readRoute()
      const current = currentRoute.current
      if (next.page === current.page && next.eventId === current.eventId && next.sessionId === current.sessionId) return
      currentRoute.current = next
      setRoute(next)
      dialogTrigger.current = null
      setDialog(null)
    }
    window.addEventListener('hashchange', followHistory)
    window.addEventListener('popstate', followHistory)
    return () => {
      window.removeEventListener('hashchange', followHistory)
      window.removeEventListener('popstate', followHistory)
    }
  }, [])

  useEffect(() => {
    if (!sessionId || eventId !== event.id) return
    const url = new URL(location.href)
    if (url.searchParams.get('event') === event.id) return
    url.searchParams.set('event', event.id)
    history.replaceState(history.state, '', url)
  }, [event.id, eventId, sessionId])

  const panels = { event, profiles, actor, dispatch, zone }
  const sessionActions = {
    selectSession: (id: string, focus?: 'comments') => openDialog({ kind: 'session', id, focus }),
    identify: () => openDialog({ kind: 'profile' }),
  }
  const programmeActions = {
    selectPosterSlot: (selection: PosterSlotSelection) => openDialog({ kind: 'posters', selection }),
    bookSlot: (slotId: string, sessionIds: string[]) => openDialog({ kind: 'booking', target: { slotId, sessionIds } }),
  }
  const zoneControl = page !== 'organizer' && deviceZone !== conferenceTimeZone ? (
    <label className="forum-timezone-control">
      <span className="forum-sr-only">Time zone</span>
      <select value={personalTime ? 'personal' : 'utc'} onChange={change => setPersonalTime(change.currentTarget.value === 'personal')}>
        <option value="utc">{conferenceTimeZone}</option>
        <option value="personal">{timeZoneLabel(deviceZone)}</option>
      </select>
    </label>
  ) : null

  return (
    <div className="forum-app">
      <header className="forum-top">
        <div className="forum-wrap forum-top-inner">
          <details className="forum-picker forum-event-select" name="forum-pickers">
            <summary>Switch event</summary>
            <div className="forum-picker-menu">
              {events.map(item => <button key={item.id} type="button" aria-current={item.id === event.id ? 'true' : undefined} onClick={change => {
                closePicker(change.currentTarget)
                selectEvent(item.id)
              }}>
                {item.title}
                {item.id === event.id && <Icon name="check" size={16} />}
              </button>)}
            </div>
          </details>
          <ProfilePicker actor={actor} profiles={profiles} signIn={signIn} signOut={signOut} create={() => openDialog({ kind: 'profile' })} />
        </div>
      </header>
      <div className="forum-wrap">
        <EventHeading event={event} zone={zone} zoneControl={zoneControl} />
        <nav className="forum-nav" aria-label="Event pages">
          {(Object.keys(pages) as Page[]).map(name => (
            <a key={name} href={pageHref(name)} aria-current={page === name ? 'page' : undefined} onClick={clearError}>{pages[name]}</a>
          ))}
        </nav>
        <main className="forum-main">
          {error && !dialog && <ForumError error={error} clearError={clearError} />}
          {page === 'sessions' && <SessionDirectory key={event.id} {...panels} {...sessionActions}
            submit={() => openDialog({ kind: actor ? 'submit' : 'profile' })}
            chooseSlot={sessionId => openDialog({ kind: 'booking', target: { sessionId } })}
            programmeHref={id => `#${programmeSessionAnchor(event.id, id)}`}
          />}
          {page === 'programme' && <Programme key={JSON.stringify([event.id, sessionId])} {...panels} {...sessionActions} {...programmeActions} focusSession={sessionId} />}
          {page === 'agenda' && <Programme key={`${event.id}-agenda`} {...panels} {...sessionActions} {...programmeActions} agenda />}
          {page === 'availability' && <Availability key={event.id} {...panels} availability={availability} />}
          {page === 'organizer' && <Organizer key={event.id} {...{ event, profiles, availability, actor, dispatch }} />}
        </main>
      </div>
      {dialog?.kind === 'profile' && <Modal title="Create a local identity" close={closeDialog}>
        {error && <ForumError error={error} clearError={clearError} />}
        <ProfileForm create={createProfile} close={closeDialog} />
      </Modal>}
      {dialog?.kind === 'submit' && actor && <Modal title="Propose a session" close={closeDialog}>
        {error && <ForumError error={error} clearError={clearError} />}
        <SessionForm profiles={profiles} actor={actor} dispatch={dispatch} close={closeDialog} />
      </Modal>}
      {dialog?.kind === 'booking' && <Modal title={'slotId' in dialog.target ? 'Book this slot' : 'Choose a slot'} close={closeDialog}>
        {error && <ForumError error={error} clearError={clearError} />}
        <SlotBooking {...panels} availability={availability} target={dialog.target} close={closeDialog} />
      </Modal>}
      {dialog?.kind === 'posters' && <Modal title="Poster slot" close={closeDialog}>
        <PosterSlot {...panels} selection={dialog.selection}
          openSession={id => openDialog({ kind: 'session', id, posterSlot: { ...dialog.selection, focusSessionId: id } })} />
      </Modal>}
      {focusedSession && <Modal title={focusedSession.title} close={closeDialog} sessionFocus={dialog?.kind === 'session' ? dialog.focus ?? 'title' : 'title'}>
        {error && <ForumError error={error} clearError={clearError} />}
        {dialog?.kind === 'session' && dialog.posterSlot && <div className="session-modal-back">
          <button type="button" className="session-thread-jump" onClick={() => programmeActions.selectPosterSlot(dialog.posterSlot!)}>Back to posters</button>
        </div>}
        <SessionDetails {...panels} availability={availability} session={focusedSession} identify={() => openDialog({ kind: 'profile' })} />
      </Modal>}
    </div>
  )
}
