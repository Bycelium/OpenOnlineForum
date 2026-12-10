import { useState } from 'react'
import { useForum } from '../app/useForum'
import type { ForumEvent, Phase, Profile } from '../core/model'
import { Availability } from './Availability'
import { Organizer } from './Organizer'
import { Programme } from './Programme'
import { ForumMark, Icon } from './Icon'
import { Modal, ProfileForm, SessionDetails, SessionForm } from './Session'
import './forum.css'

const phaseLabels: Record<Phase, string> = {
  gathering: 'Gathering availability',
  planning: 'Programme planning',
  booking: 'Booking open',
  extension: 'Extended booking',
  live: 'Live programme',
}

const nav = [
  ['Programme', 'agenda'],
  ['Availability', 'calendar'],
  ['Organizer', 'settings'],
] as const
type Page = typeof nav[number][0]
type Dialog = { kind: 'profile' | 'submit' } | { kind: 'session'; id: string }

function EventHero({ event, zone }: { event: ForumEvent; zone: string }) {
  const times = [...event.published.slots, ...event.published.blocks]
  const dates = times.length ? times : event.windows
  const start = dates.map(item => item.start).sort((a, b) => Date.parse(a) - Date.parse(b))[0]
  const end = dates.map(item => item.end).sort((a, b) => Date.parse(a) - Date.parse(b)).at(-1)
  const dateRange = start && end ? new Intl.DateTimeFormat('en-GB', {
    timeZone: zone, weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  }).formatRange(new Date(start), new Date(end)) : null
  return (
    <section className="forum-hero" aria-labelledby="event-title">
      <div className="forum-hero-main">
        <div className="forum-hero-details">
          <span className="forum-phase">{phaseLabels[event.phase]}</span>
          {dateRange && <span><Icon name="calendar" size={14} />{times.length === 0 && 'Proposed '}{dateRange}</span>}
          <span><Icon name="globe" size={14} />{zone.replaceAll('_', ' ')}</span>
        </div>
        <h1 id="event-title">{event.title}</h1>
        <p>{event.description}</p>
      </div>
      <div className="forum-hero-art" aria-hidden="true">
        <svg viewBox="0 0 406 257" preserveAspectRatio="xMidYMid slice">
          <defs>
            <pattern id="forum-grid" width="27" height="27" patternUnits="userSpaceOnUse">
              <path d="M27 0H0v27" fill="none" stroke="#acc5a5" strokeWidth=".45" opacity=".36" />
            </pattern>
          </defs>
          <path d="M93 0h313v257H93Z" fill="url(#forum-grid)" />
          <g stroke="#b8cda8" fill="none" strokeWidth=".75">
            <path d="M279 17v224M165 129h228M199 49l160 160M199 209 359 49" opacity=".65" />
            <circle cx="279" cy="129" r="108" opacity=".65" />
            <circle cx="279" cy="129" r="84" opacity=".64" />
            <circle cx="279" cy="129" r="60" opacity=".58" />
            <circle cx="279" cy="129" r="35" opacity=".65" />
            <path d="m279 21 76 32 32 76-32 76-76 32-76-32-32-76 32-76Z" />
            <path d="m279 45 59 143-143-59 143-59-59 143-59-143 143 59-143 59Z" opacity=".72" />
          </g>
          <g fill="#dfd6a2">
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
      </div>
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
    <details className="forum-profile">
      <summary aria-label={actor ? `Profile: ${actor.name}` : 'Choose profile'}>
        <span className="forum-avatar" aria-hidden="true">
          {actor ? actor.name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase() : <Icon name="user" size={17} />}
        </span>
        <span>{actor?.name ?? 'Guest'}</span>
        <Icon name="chevron" size={13} />
      </summary>
      <div className="forum-profile-menu">
        <p>Demo identities</p>
        {profiles.map(profile => (
          <button key={profile.id} type="button" onClick={event => {
            event.currentTarget.closest('details')?.removeAttribute('open')
            signIn(profile.id)
          }}>
            <span>{profile.name} <small>{profile.handle}</small></span>
            {actor?.id === profile.id && <Icon name="check" size={15} />}
          </button>
        ))}
        <button type="button" onClick={event => {
          event.currentTarget.closest('details')?.removeAttribute('open')
          signOut()
        }}>
          Browse as guest {actor === null && <Icon name="check" size={15} />}
        </button>
        <button type="button" onClick={event => {
          event.currentTarget.closest('details')?.removeAttribute('open')
          create()
        }}>Create a local identity <Icon name="plus" size={15} /></button>
      </div>
    </details>
  )
}

export function ForumError({ error, clearError }: { error: string; clearError: () => void }) {
  return (
    <div className="forum-error" role="alert">
      <span>{error}</span>
      <button className="forum-icon-button" aria-label="Dismiss message" onClick={clearError}><Icon name="close" size={16} /></button>
    </div>
  )
}

export default function App() {
  const { event, events, profiles, actor, selectEvent, signIn, signOut, createProfile, dispatch, error, clearError } = useForum()
  const [page, setPage] = useState<Page>('Programme')
  const [localTime, setLocalTime] = useState(true)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const zone = localTime ? localZone : event.timezone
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

  return (
    <div className="forum-app">
      <header className="forum-top">
        <div className="forum-wrap forum-top-inner">
          <a className="forum-brand" href="#programme" onClick={() => setPage('Programme')}>
            <span className="forum-mark"><ForumMark /></span>
            Open Online Forum
          </a>
          <label className="forum-event-select">
            <span className="forum-sr-only">Event</span>
            <select value={event.id} onChange={change => {
              selectEvent(change.currentTarget.value)
              setPage('Programme')
              closeDialog()
            }}>{events.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
            <Icon name="chevron" size={14} />
          </label>
          <div className="forum-top-actions">
            <ProfilePicker actor={actor} profiles={profiles} signIn={signIn} signOut={signOut} create={() => openDialog({ kind: 'profile' })} />
          </div>
        </div>
      </header>
      <div className="forum-wrap">
        <EventHero event={event} zone={zone} />
        <nav className="forum-nav" aria-label="Event pages">
          {nav.map(([name, icon]) => (
            <button key={name} type="button" aria-current={page === name ? 'page' : undefined} onClick={() => {
              setPage(name)
              clearError()
            }}><Icon name={icon} size={16} />{name}</button>
          ))}
          <label className="forum-nav-timezone">
            <Icon name="globe" size={15} />
            <span className="forum-sr-only">Programme time zone</span>
            <select value={localTime ? 'local' : 'event'} onChange={change => setLocalTime(change.currentTarget.value === 'local')}>
              <option value="event">Event time</option>
              <option value="local">Local time</option>
            </select>
          </label>
        </nav>
        <main className="forum-main" id="programme">
          {error && !dialog && <ForumError error={error} clearError={clearError} />}
          {page === 'Programme' && <Programme
            key={event.id}
            {...panels}
            selectSession={id => openDialog({ kind: 'session', id })}
            submit={() => openDialog({ kind: 'submit' })}
            identify={() => openDialog({ kind: 'profile' })}
            showAvailability={() => setPage('Availability')}
          />}
          {page === 'Availability' && <Availability key={event.id} {...panels} />}
          {page === 'Organizer' && <Organizer key={event.id} {...panels} />}
        </main>
      </div>
      <footer className="forum-footer">
        <div className="forum-wrap">
          <span>Open Online Forum</span>
          <span>Changes are saved in this browser.</span>
        </div>
      </footer>
      {dialog?.kind === 'profile' && <Modal title="Create a local identity" close={closeDialog}>
        {error && <ForumError error={error} clearError={clearError} />}
        <ProfileForm create={createProfile} close={closeDialog} />
      </Modal>}
      {dialog?.kind === 'submit' && <Modal title="Propose a session" close={closeDialog}>
        {error && <ForumError error={error} clearError={clearError} />}
        {actor
          ? <SessionForm profiles={profiles} actor={actor} dispatch={dispatch} close={closeDialog} />
          : <div className="forum-form"><p>Create an identity or choose an existing profile to propose a session.</p><button className="forum-button primary" onClick={() => openDialog({ kind: 'profile' })}>Create a local identity</button></div>}
      </Modal>}
      {focusedSession && <Modal title={focusedSession.title} close={closeDialog}>
        {error && <ForumError error={error} clearError={clearError} />}
        <SessionDetails {...panels} session={focusedSession} identify={() => openDialog({ kind: 'profile' })} />
      </Modal>}
    </div>
  )
}
