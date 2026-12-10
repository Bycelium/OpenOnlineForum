import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useForum } from '../app/useForum'
import { canSetForumInterest, waitingProposals } from '../core/forumPlanning'
import type { Forum, ForumEvent, Phase, Profile, Session, Slot } from '../core/model'
import { conferenceTimeZone } from '../core/time'
import { Availability } from './Availability'
import { BacklogTarget, EditionManagement, EditionNotices, EditionSignup, PlanEditionForm } from './Editions'
import { Organizer } from './Organizer'
import { Programme, SavedProposals, programmePosterSlotAnchor, programmeSessionAnchor } from './Programme'
import { Icon } from './Icon'
import { PosterSlot } from './PosterSlot'
import type { PosterSlotSelection } from './PosterSlot'
import { Modal, ProfileForm, SessionDetails, SessionForm } from './Session'
import { SessionDirectory, sessionDirectoryAnchor } from './SessionDirectory'
import { SlotBooking } from './SlotBooking'
import type { BookingTarget } from './SlotBooking'
import { TimeZonePicker } from './TimeZonePicker'
import './forum.css'

const phaseLabels: Record<Phase, string> = {
  gathering: 'Gathering availability',
  planning: 'Programme planning',
  booking: 'Booking open',
  extension: 'Capacity round in progress',
  live: 'Live programme',
}

const pages = {
  sessions: 'Sessions', availability: 'Availability', programme: 'Programme', agenda: 'My agenda', organizer: 'Organizer',
} as const
type Page = keyof typeof pages
const eventPages: Page[] = ['sessions', 'availability', 'programme']
const toolPages: Page[] = ['agenda', 'organizer']
type Dialog = { kind: 'profile' | 'submit' | 'plan-edition' } |
  { kind: 'session'; id: string; editionId?: string; focus?: 'comments'; posterSlot?: PosterSlotSelection } |
  { kind: 'posters'; editionId: string; selection: PosterSlotSelection } |
  { kind: 'booking'; editionId: string; target: BookingTarget } |
  { kind: 'edition-signup'; editionId: string; proposalId?: string }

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
    forumId: url.searchParams.get('forum'),
    sessionId: target ? decodeRoutePart(session) : null,
  }
}

function decodeRoutePart(part: string) {
  try { return decodeURIComponent(part) } catch { return null }
}

const timeZoneKey = 'open-online-forum.display-time-zone'

function readDisplayZone() {
  try {
    const saved = localStorage.getItem(timeZoneKey)
    if (!saved || saved === 'system') return 'system'
    new Intl.DateTimeFormat('en', { timeZone: saved })
    return saved
  } catch {
    return 'system'
  }
}

function closePicker(button: HTMLButtonElement) {
  const picker = button.closest('details')
  if (!picker) return
  picker.open = false
  picker.querySelector('summary')?.focus()
}

function EventHeading({ forum, event, zone, zoneDisplay }: { forum: Forum; event: ForumEvent | null; zone: string; zoneDisplay: ReactNode }) {
  const scheduled = event ? [...event.published.slots, ...event.published.blocks] : []
  const start = Math.min(...scheduled.map(item => Date.parse(item.start)))
  const end = Math.max(...scheduled.map(item => Date.parse(item.end)))
  const dates = scheduled.length ? new Intl.DateTimeFormat('en-GB', {
    timeZone: zone, day: 'numeric', month: 'long', year: 'numeric',
  }).formatRange(new Date(start), new Date(end - 1)) : null

  return (
    <section className="forum-event-heading" aria-labelledby="event-title">
      <div className="forum-event-content">
        <h1 id="event-title">{forum.title}</h1>
        {forum.description && <p className="forum-event-description">{forum.description}</p>}
        <ul className="forum-event-meta">
          {event && <><li className="forum-phase">{event.title} · {phaseLabels[event.phase]}</li>
            <li>{dates ? <>Published dates · {dates}</> : 'Dates under discussion'}</li></>}
          {!event && <li className="forum-phase">No edition yet</li>}
          {zoneDisplay && <li>{zoneDisplay}</li>}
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

function EventNavigation({ page, clearError }: { page: Page; clearError: () => void }) {
  function link(name: Page) {
    return <li key={name}><a href={pageHref(name)} aria-current={name === page ? 'page' : undefined} onClick={clearError}>{pages[name]}</a></li>
  }

  return (
    <nav className="forum-nav" aria-label="Event pages">
      <ul>{eventPages.map(link)}</ul>
      <ul className="forum-nav-tools">{toolPages.map(link)}</ul>
    </nav>
  )
}

function ContextPicker({ label, options, current, select }: {
  label: string
  options: { id: string; title: string }[]
  current?: string
  select: (id: string) => void
}) {
  return (
    <details className="forum-picker forum-event-select" name="forum-pickers">
      <summary>{label}</summary>
      <div className="forum-picker-menu">
        {options.map(item => <button key={item.id} type="button" aria-current={item.id === current ? 'true' : undefined} onClick={change => {
          closePicker(change.currentTarget)
          select(item.id)
        }}>
          {item.title}
          {item.id === current && <Icon name="check" size={16} />}
        </button>)}
      </div>
    </details>
  )
}

export default function App() {
  const [route, setRoute] = useState(readRoute)
  const currentRoute = useRef(route)
  const { page, eventId, forumId, sessionId } = route
  const { forum, forums, event: selectedEvent, events, profiles, availability, actor, signIn, signOut, createProfile, createEdition, dispatch, error, clearError } = useForum(eventId, forumId)
  const [displayZone, setDisplayZone] = useState(readDisplayZone)
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const dialogTrigger = useRef<HTMLElement | null>(null)
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const deviceZone = !browserZone || ['Etc/UTC', 'Etc/GMT', 'GMT'].includes(browserZone) ? conferenceTimeZone : browserZone
  const zone = page === 'organizer' ? conferenceTimeZone : displayZone === 'system' ? deviceZone : displayZone
  const forumEditions = events.filter(item => forum.editionIds.includes(item.id))
  const editions = forumEditions.map(edition => {
    const label = `Edition ${forum.editionIds.indexOf(edition.id) + 1}`
    if (edition.title === forum.title) return { ...edition, title: label }
    const duplicate = forumEditions.some(other => other.id !== edition.id && other.title === edition.title)
    return duplicate ? { ...edition, title: `${edition.title} · ${label}` } : edition
  })
  const event = editions.find(edition => edition.id === selectedEvent?.id) ?? null
  const waiting = waitingProposals(forum, editions).length
  const canOrganize = Boolean(actor && forum.organizerIds.includes(actor.id))
  const focusedSession = dialog?.kind === 'session' ? forum.sessions.find(session => session.id === dialog.id) : null
  const dialogEdition = dialog && 'editionId' in dialog
    ? editions.find(edition => edition.id === dialog.editionId)
    : undefined
  const sessionEdition = dialogEdition ?? (focusedSession && (
    (event?.sessions.some(session => session.id === focusedSession.id) && event) ||
    editions.find(edition => edition.sessions.some(session => session.id === focusedSession.id))
  ))

  function chooseDisplayZone(value: string) {
    setDisplayZone(value)
    try { localStorage.setItem(timeZoneKey, value) } catch { /* The setting remains available for this visit. */ }
  }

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
    const anchor = booking && (page === 'sessions' ? sessionDirectoryAnchor(forum.id, booking.session.id)
      : event && (booking.slot.format === 'poster' ? programmePosterSlotAnchor(event.id, booking.slot.id)
        : programmeSessionAnchor(event.id, booking.session.id)))
    requestAnimationFrame(() => {
      const fallback = trigger?.isConnected ? trigger : document.querySelector<HTMLElement>('.forum-nav [aria-current]')
      const target = (anchor && document.getElementById(anchor)) || fallback
      target?.focus({ preventScroll: !anchor })
    })
  }

  function navigate(forum: string, edition: string | null, page: Page) {
    const url = new URL(location.href)
    url.searchParams.set('forum', forum)
    if (edition) url.searchParams.set('event', edition)
    else url.searchParams.delete('event')
    url.hash = page === 'sessions' ? '' : page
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
      if (next.page === current.page && next.eventId === current.eventId && next.forumId === current.forumId && next.sessionId === current.sessionId) return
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
    if (!sessionId || !event || eventId !== event.id) return
    const url = new URL(location.href)
    if (url.searchParams.get('event') === event.id) return
    url.searchParams.set('event', event.id)
    history.replaceState(history.state, '', url)
  }, [event?.id, eventId, sessionId])

  const panels = { profiles, actor, dispatch, zone }
  const identify = () => openDialog({ kind: 'profile' })
  const toggleInterest = (sessionId: string) => {
    if (actor) void dispatch({ type: 'forum-interest', forumId: forum.id, sessionId })
    else identify()
  }
  const selectSession = (id: string, focus?: 'comments') => openDialog({ kind: 'session', id, focus })
  const programmeActions = {
    selectSession: (id: string) => openDialog({ kind: 'session', id, editionId: event?.sessions.some(session => session.id === id) ? event.id : undefined }),
    selectPosterSlot: (selection: PosterSlotSelection) => {
      if (event) openDialog({ kind: 'posters', editionId: event.id, selection })
    },
    bookSlot: (slotId: string, sessionIds: string[]) => {
      if (event) openDialog({ kind: 'booking', editionId: event.id, target: { slotId, sessionIds } })
    },
  }
  const planEdition = () => openDialog({ kind: 'plan-edition' })
  const selectEdition = (id: string) => navigate(forum.id, id, page)
  const signup = (editionId: string, proposalId?: string) => openDialog({ kind: 'edition-signup', editionId, proposalId })
  const chooseSlot = (editionId: string, sessionId: string) => openDialog({ kind: 'booking', editionId, target: { sessionId } })
  const zoneControl = page !== 'organizer' && <TimeZonePicker zone={zone} deviceZone={deviceZone} onChange={chooseDisplayZone} />

  return (
    <div className="forum-app">
      <header className="forum-top">
        <div className="forum-wrap forum-top-inner">
          <div className="forum-top-controls">
            {forums.length > 1 && <ContextPicker label="Switch forum" options={forums} current={forum.id} select={id => navigate(id, null, 'sessions')} />}
            {editions.length > 0 && <ContextPicker label="Choose edition" options={editions} current={event?.id} select={selectEdition} />}
          </div>
          <div className="forum-top-controls forum-top-account">
            <EditionNotices {...{ editions, forum, actor }} open={signup} />
            <ProfilePicker actor={actor} profiles={profiles} signIn={signIn} signOut={signOut} create={identify} />
          </div>
        </div>
      </header>
      <div className="forum-wrap">
        <EventHeading {...{ forum, event, zone }} zoneDisplay={page !== 'availability' && (zoneControl || 'Schedule time zone · UTC')} />
        <div className="forum-workspace">
          <EventNavigation page={page} clearError={clearError} />
          <main className="forum-main">
            {error && !dialog && <ForumError error={error} clearError={clearError} />}
            {page === 'sessions' && <>
              <BacklogTarget waiting={waiting} target={forum.sessionTarget} plan={canOrganize ? planEdition : undefined} />
              <SessionDirectory key={forum.id} {...panels} {...{ forum, editions, selectSession, toggleInterest, chooseSlot }}
                selectedEdition={event} enroll={signup}
                submit={() => openDialog({ kind: actor ? 'submit' : 'profile' })}
                manageBooking={(editionId, id) => openDialog({ kind: 'session', id, editionId })}
                programmeHref={(editionId, id) => `#${programmeSessionAnchor(editionId, id)}`}
              />
            </>}
            {page === 'programme' && (event
              ? <Programme key={JSON.stringify([event.id, sessionId])} {...panels} {...programmeActions} {...{ event, toggleInterest }} focusSession={sessionId} />
              : <p className="forum-empty">The programme will appear here after an edition is planned.</p>)}
            {page === 'agenda' && (event
              ? <Programme key={`${event.id}-agenda`} {...panels} {...programmeActions} {...{ event, toggleInterest }} agenda forumSessions={forum.sessions} />
              : <section aria-label="My agenda">{actor && forum.sessions.some(session => session.interested.includes(actor.id))
                ? <SavedProposals sessions={forum.sessions.filter(session => session.interested.includes(actor.id))} selectSession={selectSession} />
                : <p className="forum-empty">{actor ? 'Your agenda has no saved sessions.' : 'Choose a demo profile to see your agenda.'}</p>}</section>)}
            {page === 'availability' && (event
              ? <Availability key={event.id} {...panels} event={event} availability={availability} zoneControl={zoneControl} />
              : <div className="forum-no-edition"><p className="forum-empty">Proposed dates will appear here when planning opens for an edition.</p>{zoneControl}</div>)}
            {page === 'organizer' && <>
              {canOrganize && <EditionManagement key={forum.id} {...{ forum, waiting }} plan={planEdition}
                saveTarget={target => dispatch({ type: 'set-session-target', forumId: forum.id, target })} />}
              {event ? <Organizer key={event.id} {...{ event, profiles, availability, actor, dispatch }} />
                : !canOrganize && <p className="forum-empty">An organizer profile can plan the first edition.</p>}
            </>}
          </main>
        </div>
      </div>
      {dialog?.kind === 'profile' && <Modal title="Create a local identity" close={closeDialog}>
        {error && <ForumError error={error} clearError={clearError} />}
        <ProfileForm create={createProfile} close={closeDialog} />
      </Modal>}
      {dialog?.kind === 'submit' && actor && <Modal title="Propose a session" close={closeDialog}>
        {error && <ForumError error={error} clearError={clearError} />}
        <SessionForm profiles={profiles} actor={actor} submitProposal={proposal => dispatch({ type: 'forum-submit', forumId: forum.id, ...proposal })} close={closeDialog} />
      </Modal>}
      {dialog?.kind === 'plan-edition' && <Modal title="Plan an edition" close={closeDialog}>
        {error && <ForumError error={error} clearError={clearError} />}
        <PlanEditionForm onCreate={async title => {
          const id = await createEdition(title)
          if (id) navigate(forum.id, id, 'organizer')
        }} />
      </Modal>}
      {dialog?.kind === 'edition-signup' && dialogEdition && <Modal title={dialogEdition.title} close={closeDialog}>
        {error && <ForumError error={error} clearError={clearError} />}
        <EditionSignup {...{ forum, actor }} edition={dialogEdition} proposalId={dialog.proposalId}
          enroll={sessionId => dispatch({ type: 'enroll-session', forumId: forum.id, editionId: dialogEdition.id, sessionId })}
          chooseSlot={id => chooseSlot(dialogEdition.id, id)} />
      </Modal>}
      {dialog?.kind === 'booking' && dialogEdition && <Modal title={'slotId' in dialog.target ? 'Book this slot' : 'Choose a slot'} close={closeDialog}>
        {error && <ForumError error={error} clearError={clearError} />}
        <SlotBooking {...panels} event={dialogEdition} dispatch={command => dispatch(command, dialogEdition.id)}
          availability={availability} target={dialog.target} close={closeDialog} />
      </Modal>}
      {dialog?.kind === 'posters' && dialogEdition && <Modal title="Poster slot" close={closeDialog}>
        <PosterSlot {...panels} event={dialogEdition} selection={dialog.selection}
          openSession={id => openDialog({ kind: 'session', id, editionId: dialogEdition.id, posterSlot: { ...dialog.selection, focusSessionId: id } })} />
      </Modal>}
      {focusedSession && <Modal title={focusedSession.title} close={closeDialog} sessionFocus={dialog?.kind === 'session' ? dialog.focus ?? 'title' : 'title'}>
        {error && <ForumError error={error} clearError={clearError} />}
        {dialog?.kind === 'session' && dialog.posterSlot && <div className="session-modal-back">
          <button type="button" className="session-thread-jump" onClick={() => programmeActions.selectPosterSlot(dialog.posterSlot!)}>Back to posters</button>
        </div>}
        <SessionDetails {...panels} event={sessionEdition || null} availability={availability} session={focusedSession}
          dispatch={command => dispatch(command, sessionEdition?.id)}
          canSetInterest={canSetForumInterest(forum, editions, focusedSession.id)}
          toggleInterest={() => toggleInterest(focusedSession.id)}
          postComment={text => dispatch({ type: 'forum-comment', forumId: forum.id, sessionId: focusedSession.id, text })} />
      </Modal>}
    </div>
  )
}
