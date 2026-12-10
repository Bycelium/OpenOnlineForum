import { useState } from 'react'
import type { ReactNode } from 'react'
import { useForum } from '../app/useForum'
import type { ForumEvent, Phase, Profile } from '../core/model'
import { Availability } from './Availability'
import { Organizer } from './Organizer'
import { Programme } from './Programme'
import { Icon } from './Icon'
import { Modal, ProfileForm, SessionDetails, SessionForm } from './Session'
import './forum.css'

const phaseLabels: Record<Phase, string> = {
  gathering: 'Gathering availability',
  planning: 'Programme planning',
  booking: 'Booking open',
  extension: 'Extended booking',
  live: 'Live programme',
}

const pages = ['Programme', 'Availability', 'Organizer'] as const
type Page = typeof pages[number]
type Dialog = { kind: 'profile' | 'submit' } | { kind: 'session'; id: string }

function closePicker(button: HTMLButtonElement) {
  const picker = button.closest('details')
  if (!picker) return
  picker.open = false
  picker.querySelector('summary')?.focus()
}

function displayZone(zone: string) {
  return zone.replaceAll('_', ' ')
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
      <h1 id="event-title">{event.title}</h1>
      {event.description && <p className="forum-event-description">{event.description}</p>}
      <ul className="forum-event-meta">
        <li className="forum-phase">{phaseLabels[event.phase]}</li>
        {dates && <li>{scheduled.length > 0 ? 'Example dates · ' : 'Proposed dates · '}{dates}</li>}
        <li>{zoneControl ?? displayZone(zone)}</li>
      </ul>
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
  const { event, events, profiles, actor, selectEvent, signIn, signOut, createProfile, dispatch, error, clearError } = useForum()
  const [page, setPage] = useState<Page>('Programme')
  const [localTime, setLocalTime] = useState(true)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const zone = page === 'Organizer' || !localTime ? event.timezone : localZone
  const focusedSession = dialog?.kind === 'session' ? event.sessions.find(session => session.id === dialog.id) : null

  function openDialog(next: Dialog) {
    clearError()
    setDialog(next)
  }

  function closeDialog() {
    clearError()
    setDialog(null)
  }

  const panels = { event, profiles, actor, dispatch, zone }
  const zoneControl = page !== 'Organizer' && localZone !== event.timezone ? (
    <label className="forum-timezone-control">
      <span className="forum-sr-only">Time zone</span>
      <select value={localTime ? 'local' : 'event'} onChange={change => setLocalTime(change.currentTarget.value === 'local')}>
        <option value="event">{displayZone(event.timezone)} (event)</option>
        <option value="local">{displayZone(localZone)} (local)</option>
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
                setPage('Programme')
                closeDialog()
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
          {pages.map(name => (
            <button key={name} type="button" aria-current={page === name ? 'page' : undefined} onClick={() => {
              setPage(name)
              clearError()
            }}>{name}</button>
          ))}
        </nav>
        <main className="forum-main">
          {error && !dialog && <ForumError error={error} clearError={clearError} />}
          {page === 'Programme' && <Programme
            key={event.id}
            {...panels}
            selectSession={id => openDialog({ kind: 'session', id })}
            submit={() => openDialog({ kind: actor ? 'submit' : 'profile' })}
            identify={() => openDialog({ kind: 'profile' })}
          />}
          {page === 'Availability' && <Availability key={event.id} {...panels} />}
          {page === 'Organizer' && <Organizer key={event.id} {...panels} />}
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
      {focusedSession && <Modal title={focusedSession.title} close={closeDialog}>
        {error && <ForumError error={error} clearError={clearError} />}
        <SessionDetails {...panels} session={focusedSession} identify={() => openDialog({ kind: 'profile' })} />
      </Modal>}
    </div>
  )
}
