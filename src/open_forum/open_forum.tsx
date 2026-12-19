import { useEffect, useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { useForum } from './use_forum'
import { slotAvailability } from '../share_availability/calendar'
import { activeBooking, canBookProposal, sessionBookings, sessionStatus } from '../claim_slot/check_booking'
import { forumAvailabilityParticipants, waitingProposals, withForumSessions } from './project_sessions'
import type { ForumIdentity } from '../domain/forum'
import type { Command, ForumData } from './data'
import type { Profile } from './model'
import type { ForumEvent, Slot, SlotRequestChoice } from '../view_programme/model'
import { conferenceTimeZone } from '../time'
import { Availability } from '../share_availability/share_availability'
import { hasAvailabilityAnswerSoon } from '../share_availability/measure_availability'
import { bookingInvitations, EditionInvites } from '../plan_edition/plan_edition'
import { editionStage, isBookingOpen } from '../plan_edition/edition_stage'
import { editionDate, editionLabel } from '../plan_edition/label_edition'
import { venueLink } from '../plan_edition/edition_venue'
import { CreateForumForm, ForumPicker } from '../create_forum/create_forum'
import { EditionDiscussion, EditionDiscussionButton } from '../discuss_edition/read_edition_discussion'
import { Organizer } from '../draft_programme/draft_programme'
import { Programme, SavedProposals, programmeSessionAnchor } from '../view_programme/view_programme'
import { proposalsForSlot } from '../claim_slot/choose_slot'
import { Icon } from '../shared/icon'
import { PosterSlot } from '../view_programme/view_poster_slot'
import type { PosterSlotSelection } from '../view_programme/view_poster_slot'
import { SessionDetails } from '../browse_sessions/read_session'
import { SessionForm } from '../propose_session/propose_session'
import { Modal } from '../shared/modal'
import { SessionDirectory, sessionDirectoryAnchor } from '../browse_sessions/browse_sessions'
import { BookingAvailability, SlotBooking, SlotBookingChoices, bookingAvailabilityTitle, bookingReviewProblem } from '../claim_slot/claim_slot'
import type { BookingReview } from '../claim_slot/claim_slot'
import { SlotRequest } from '../claim_slot/request_slot'
import { TimeZonePicker } from './choose_time_zone'
import type { DisplayPreferences } from './store_display_preferences'
import './open_forum.css'

const editionStageLabels: Record<ReturnType<typeof editionStage>, string> = {
  draft: 'Draft', confirmed: 'Confirmed', live: 'Live', past: 'Past',
}

const pages = {
  sessions: 'Sessions', availability: 'Availability', programme: 'Programme', agenda: 'My agenda', organizer: 'Organizer',
} as const
type Page = keyof typeof pages
type BookingContext = { editionId: string; actorId: string }
type SlotBookingContext = BookingContext & { slotId: string }
type BookingDialog = BookingContext & BookingReview & { kind: 'booking'; fromChoices?: boolean }
type BookingChoicesDialog = SlotBookingContext & { kind: 'booking-choices' }
type BookingStep = BookingDialog | BookingChoicesDialog
type BookingAvailabilityDialog = SlotBookingContext & {
  kind: 'booking-availability'
  next: BookingStep
  slot: Slot
  showCalendar?: true
  advance?: true
}
type ProgrammeBookingDialog = BookingStep | BookingAvailabilityDialog
type BookingSelection = BookingContext & { sessionId: string | null; slotId?: string }
type BookingResult = BookingContext & { slotId: string; message: string }
type SessionDialog = { kind: 'session'; id: string; editionId?: string; slotId?: string; focus?: 'comments' | 'compose'; posterSlot?: PosterSlotSelection }
type WorkDialog = { kind: 'submit' | 'create-forum' } |
  SessionDialog | { kind: 'rerun'; original: SessionDialog } |
  { kind: 'edition-discussion'; editionId: string } |
  { kind: 'posters'; editionId: string; selection: PosterSlotSelection } |
  { kind: 'request'; editionId: string; sessionId?: string; actorId?: string }
type Dialog = WorkDialog | ProgrammeBookingDialog
type ReturnPoint = { trigger: HTMLElement | null; x: number; y: number }
type IdentityDialog = { returnTo: ReturnPoint; resume?: WorkDialog; action?: { command: Command; editionId?: string }; interest?: string; planEdition?: true }
type AvailabilityPrompt = { actorId: string; returnTo: ReturnPoint; sessionId?: string }
type ProposalCommand = Extract<Command, { type: 'forum-submit' | 'offer-rerun' }>

function isProgrammeBookingDialog(dialog: Dialog | null): dialog is ProgrammeBookingDialog {
  return dialog?.kind === 'booking' || dialog?.kind === 'booking-choices' || dialog?.kind === 'booking-availability'
}

function bookingAvailabilityProblem(event: ForumEvent, prompt: BookingAvailabilityDialog, now: number, editions: ForumEvent[]) {
  if (!isBookingOpen(event, now)) return 'Booking is closed.'
  const current = event.published.slots.find(slot => slot.id === prompt.slotId)
  const { slot, next, actorId } = prompt
  if (!current || current.start !== slot.start || current.end !== slot.end || current.roomId !== slot.roomId || current.format !== slot.format) {
    return 'This slot has changed. Return to the programme to choose a slot.'
  }
  if (next.kind === 'booking') return bookingReviewProblem(event, actorId, next, now, editions)
  return proposalsForSlot(event, actorId, slot.id, now, editions).length ? null : 'This slot is no longer available for your sessions.'
}

function editionHref(forumId: string, editionId: string | null, page: Page) {
  const url = new URL(location.href)
  url.searchParams.set('forum', forumId)
  if (editionId) url.searchParams.set('event', editionId)
  else url.searchParams.delete('event')
  url.hash = page === 'sessions' ? '' : page
  return url.href
}

function readRoute() {
  const url = new URL(location.href)
  const [path, detail, session, slot] = url.hash.slice(1).split('/')
  const page: Page = Object.hasOwn(pages, path) ? path as Page : 'sessions'
  const target = page === 'programme' && detail && session
  return {
    page,
    eventId: target ? decodeRoutePart(detail) : url.searchParams.get('event'),
    forumId: url.searchParams.get('forum'),
    sessionId: target ? decodeRoutePart(session) : null,
    slotId: target && slot ? decodeRoutePart(slot) : null,
  }
}

function returnPoint(trigger?: HTMLElement): ReturnPoint {
  return { trigger: trigger ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null), x: window.scrollX, y: window.scrollY }
}

function restorePoint({ trigger, x, y }: ReturnPoint) {
  requestAnimationFrame(() => {
    if (trigger?.isConnected) trigger.focus({ preventScroll: true })
    if (window.scrollX !== x || window.scrollY !== y) window.scrollTo(x, y)
  })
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

function EventHeading({ forum, event, title, page, now, zone, zoneDisplay, action, unplanned }: {
  forum: ForumIdentity
  event: ForumEvent | null
  title?: string
  page: Page
  now: number
  zone: string
  zoneDisplay: ReactNode
  action?: ReactNode
  unplanned?: number
}) {
  const stage = event && editionStage(event, now)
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
        {page === 'sessions' && forum.description && <p className="forum-event-description">{forum.description}</p>}
        <ul className="forum-event-meta">
          {stage && <li className="forum-phase">{title}{stage !== 'draft' && ` · ${editionStageLabels[stage]}`}</li>}
          {dates && <li>{dates}</li>}
          {!event && page === 'organizer' && <li className="forum-phase">No draft yet</li>}
          {zoneDisplay && <li>{zoneDisplay}</li>}
        </ul>
        {(action || unplanned !== undefined) && <div className="forum-event-action">
          {action}
          {unplanned !== undefined && <p>{unplanned === 0 ? 'No unplanned proposals' : `${unplanned} unplanned ${unplanned === 1 ? 'proposal' : 'proposals'}`}</p>}
        </div>}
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

function AccountPicker({ actor, signOut, identify }: { actor: Profile | null; signOut?: () => void; identify: () => void }) {
  if (!actor) return <button type="button" className="forum-button subtle" onClick={identify}>Sign in</button>
  return (
    <details className="forum-picker" name="forum-pickers">
      <summary>{actor.name}</summary>
      <div className="forum-picker-menu">
        <p className="forum-account-handle">@{actor.handle}</p>
        {signOut && <button type="button" onClick={event => {
          closePicker(event.currentTarget)
          signOut()
        }}>Sign out</button>}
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

type PageLink = (page: Page) => { href: string; onClick: (click: MouseEvent<HTMLAnchorElement>) => void }

interface ProfileControls {
  actor: Profile | null
  profiles: Profile[]
  selectProfile: (id: string) => boolean
}

export interface PageNoticeContext {
  page: Page
  data: ForumData
  event: ForumEvent | null
  pageLink: PageLink
  refresh: () => void
}

interface AppProps {
  renderHeaderControl?: (controls: ProfileControls) => ReactNode
  renderSignIn?: (controls: ProfileControls & {
    signInWith: (resolveProfile: () => Promise<string>) => Promise<boolean>
  }) => ReactNode
  renderPageNotice?: (context: PageNoticeContext) => ReactNode
  canSignOut?: boolean
  showForums?: boolean
  displayPreferences?: DisplayPreferences
}

function EventNavigation({ page, canOrganize, pageLink }: {
  page: Page
  canOrganize: boolean
  pageLink: PageLink
}) {
  function link(name: Page) {
    return <li key={name}><a {...pageLink(name)} aria-current={name === page ? 'page' : undefined}>{pages[name]}</a></li>
  }

  return (
    <nav className="forum-nav" aria-label="Event pages">
      <ul>{link('sessions')}{link('availability')}{link('programme')}{link('agenda')}{canOrganize && link('organizer')}</ul>
    </nav>
  )
}

function ContextPicker({ label, options, current, select, now, zone, labelEdition }: {
  label: string
  options: ForumEvent[]
  current?: string
  select: (id: string) => void
  now: number
  zone: string
  labelEdition: (edition: ForumEvent) => string
}) {
  const items = options.map(edition => ({ edition, label: labelEdition(edition) }))
  const dateFormat = new Intl.DateTimeFormat('en-GB', { timeZone: zone, day: 'numeric', month: 'long' })
  return (
    <details className="forum-picker" name="forum-pickers">
      <summary>{label}</summary>
      <div className="forum-picker-menu">
        {items.map(({ edition, label }) => {
          const stage = editionStage(edition, now)
          const day = editionDate(edition)
          const exactDay = day !== undefined && Number.isFinite(day) && items.some(item => item.edition.id !== edition.id && item.label === label) ? dateFormat.format(day) : null
          const detail = [stage !== 'draft' ? editionStageLabels[stage] : null, exactDay].filter(Boolean).join(' · ')
          return <button key={edition.id} type="button" aria-current={edition.id === current ? 'true' : undefined} onClick={change => {
            closePicker(change.currentTarget)
            select(edition.id)
          }}>
            <span>{label}{detail && <small>{detail}</small>}</span>
            {edition.id === current && <Icon name="check" size={16} />}
          </button>
        })}
      </div>
    </details>
  )
}

export default function App({ renderHeaderControl, renderSignIn, renderPageNotice, canSignOut = true, showForums = true, displayPreferences }: AppProps) {
  const [route, setRoute] = useState(readRoute)
  const currentRoute = useRef(route)
  const { eventId, forumId, sessionId, slotId } = route
  const { data, forum, event, requestedEdition, publicEditions: editions, organizerEditions, activeEdition, draftEdition, now,
    actor, signIn, signOut, signInWith, refresh, planEdition, createForum, dispatch, saveProposal, setInterest, editAvailability, postEditionComment,
    error, clearError } = useForum(eventId, forumId, route.page === 'organizer')
  const { forums, profiles, availability } = data
  const currentActor = useRef(actor?.id)
  const [displayZone, setDisplayZone] = useState(() => displayPreferences?.readZone() ?? 'system')
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [identityDialog, setIdentityDialog] = useState<IdentityDialog | null>(null)
  const [availabilityPrompt, setAvailabilityPrompt] = useState<AvailabilityPrompt | null>(null)
  const [selectedBooking, setSelectedBooking] = useState<BookingSelection | null>(null)
  const [savedBooking, setSavedBooking] = useState<BookingResult | null>(null)
  const [directoryRevision, setDirectoryRevision] = useState(0)
  const [planningEdition, setPlanningEdition] = useState(false)
  const openingPlan = useRef(false)
  const dialogTrigger = useRef<HTMLElement | null>(null)
  const prompted = useRef(false)
  const savingInterests = useRef(new Set<string>())
  const activeBookingDialog = useRef<ProgrammeBookingDialog | null>(null)
  const canOrganize = Boolean(actor)
  const page = route.page === 'organizer' && !canOrganize ? 'sessions' : route.page
  const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const deviceZone = !browserZone || ['Etc/UTC', 'Etc/GMT', 'GMT'].includes(browserZone) ? conferenceTimeZone : browserZone
  const zone = page === 'organizer' ? conferenceTimeZone : displayZone === 'system' ? deviceZone : displayZone
  const headingEdition = page === 'sessions' ? activeEdition ?? draftEdition : event
  const ownDrafts = organizerEditions.filter(edition => editionStage(edition, now) === 'draft')
  const labelEdition = (edition: ForumEvent) => editionLabel(edition, editionStage(edition, now) === 'draft' ? ownDrafts : editions)
  const invitations = bookingInvitations(editions, forum, actor, now)
  const canChooseNextSlot = activeEdition !== null && invitations.includes(activeEdition)
  const bookingEvent = event && withForumSessions(event, forum)
  const bookingSelection = page === 'programme' && event && isBookingOpen(event, now) &&
    selectedBooking?.editionId === event.id && selectedBooking.actorId === actor?.id ? selectedBooking : undefined
  const bookingResult = page === 'programme' && savedBooking && savedBooking.editionId === event?.id &&
    savedBooking.actorId === actor?.id ? savedBooking : undefined
  const waiting = waitingProposals(forum, editions, now).length
  const participantIds = forumAvailabilityParticipants(forum, editions, now)
  const focusedSession = dialog?.kind === 'session' ? forum.sessions.find(session => session.id === dialog.id) : null
  const originalSession = dialog?.kind === 'rerun' ? forum.sessions.find(session => session.id === dialog.original.id) : null
  const dialogEdition = dialog && 'editionId' in dialog
    ? editions.find(edition => edition.id === dialog.editionId)
    : undefined
  const sessionRecords = focusedSession ? sessionBookings(editions, focusedSession.id) : []
  const status = sessionStatus(sessionRecords, now)
  const focusedBooking = (dialog?.kind === 'session' && dialog.slotId && sessionRecords.find(({ edition, slot }) =>
    edition.id === dialog.editionId && slot.id === dialog.slotId)) ||
    sessionRecords.find(({ booking, slot }) => !booking.missed && Date.parse(slot.end) > now) ||
    sessionRecords.find(({ booking }) => !booking.missed)
  const bookingEdition = focusedSession && [focusedBooking?.edition, event, ...editions].find(edition =>
    edition && isBookingOpen(edition, now) && (activeBooking(edition, focusedSession.id, now) ||
      (canBookProposal(editions, edition, focusedSession.id, now) && edition.published.slots.some(slot =>
        slot.format === focusedSession.format && Date.parse(slot.end) > now))))
  const previousRun = focusedSession && forum.sessions.find(session => session.id === focusedSession.rerunOf)
  const rerun = focusedSession && forum.sessions.find(session => session.rerunOf === focusedSession.id)
  const bookingDialog = page === 'programme' && isProgrammeBookingDialog(dialog) &&
    dialog.actorId === actor?.id && dialog.editionId === event?.id ? dialog : null
  const slotPrompt = bookingDialog?.kind === 'booking-availability' ? bookingDialog : null
  const personalSlotStatus = slotPrompt ? slotAvailability(availability, slotPrompt.actorId, slotPrompt.slot) : 'available'
  const slotPromptProblem = slotPrompt && bookingEvent ? bookingAvailabilityProblem(bookingEvent, slotPrompt, now, editions) : null

  function chooseDisplayZone(value: string) {
    setDisplayZone(value)
    displayPreferences?.writeZone(value)
  }

  function openDialog(next: Dialog) {
    if (!dialog) dialogTrigger.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    clearError()
    activeBookingDialog.current = isProgrammeBookingDialog(next) ? next : null
    setDialog(next)
  }

  function closeDialog() {
    if (dialog?.kind === 'rerun') {
      clearError()
      setDialog(dialog.original)
      return
    }
    const trigger = dialogTrigger.current
    dialogTrigger.current = null
    activeBookingDialog.current = null
    clearError()
    setDialog(null)
    if (!dialog) return
    requestAnimationFrame(() => {
      const target = trigger?.isConnected ? trigger : document.querySelector<HTMLElement>('.forum-nav [aria-current]')
      target?.focus({ preventScroll: true })
    })
  }

  function navigate(forum: string, edition: string | null, page: Page) {
    const href = editionHref(forum, edition, page)
    if (href !== location.href) history.pushState(null, '', href)
    const next = readRoute()
    currentRoute.current = next
    setRoute(next)
    dialogTrigger.current = null
    activeBookingDialog.current = null
    setDialog(null)
    setIdentityDialog(null)
    setAvailabilityPrompt(null)
    setSelectedBooking(null)
    setSavedBooking(null)
    clearError()
  }

  useEffect(() => {
    function followHistory() {
      const next = readRoute()
      const current = currentRoute.current
      if (next.page === current.page && next.eventId === current.eventId && next.forumId === current.forumId &&
        next.sessionId === current.sessionId && next.slotId === current.slotId) return
      currentRoute.current = next
      setRoute(next)
      dialogTrigger.current = null
      activeBookingDialog.current = null
      setDialog(null)
      setIdentityDialog(null)
      setAvailabilityPrompt(null)
      setSelectedBooking(null)
      setSavedBooking(null)
    }
    window.addEventListener('hashchange', followHistory)
    window.addEventListener('popstate', followHistory)
    return () => {
      window.removeEventListener('hashchange', followHistory)
      window.removeEventListener('popstate', followHistory)
    }
  }, [])

  useEffect(() => {
    const actorId = actor?.id
    currentActor.current = actorId
    setSelectedBooking(current => current?.actorId === actorId ? current : null)
    setSavedBooking(current => current?.actorId === actorId ? current : null)
    setAvailabilityPrompt(current => current?.actorId === actorId ? current : null)
    if (activeBookingDialog.current && activeBookingDialog.current.actorId !== actorId) activeBookingDialog.current = null
    setDialog(current => {
      if ((isProgrammeBookingDialog(current) || current?.kind === 'request') &&
        current.actorId && current.actorId !== actorId) {
        return null
      }
      return current
    })
  }, [actor?.id])

  useEffect(() => {
    if (!slotPrompt?.advance || activeBookingDialog.current !== slotPrompt) return
    const next = !slotPromptProblem && personalSlotStatus === 'available' ? slotPrompt.next : { ...slotPrompt, advance: undefined }
    activeBookingDialog.current = next
    setDialog(next)
  }, [slotPrompt, personalSlotStatus, slotPromptProblem])

  useEffect(() => {
    if (eventId && !requestedEdition) {
      history.replaceState(history.state, '', editionHref(forum.id, null, page))
      const next = readRoute()
      currentRoute.current = next
      setRoute(next)
      return
    }
    if (!sessionId || !requestedEdition) return
    const url = new URL(location.href)
    if (url.searchParams.get('event') === requestedEdition.id) return
    url.searchParams.set('event', requestedEdition.id)
    history.replaceState(history.state, '', url)
  }, [eventId, forum.id, page, requestedEdition, sessionId])

  const panels = { profiles, actor, dispatch, zone }
  function identify(resume?: WorkDialog, action?: { command: Command; editionId?: string }) {
    clearError()
    setIdentityDialog({ resume, action, returnTo: returnPoint() })
  }

  function closeIdentity() {
    if (!identityDialog) return
    const { returnTo } = identityDialog
    setIdentityDialog(null)
    clearError()
    restorePoint(returnTo)
  }

  function closeAvailabilityPrompt() {
    if (!availabilityPrompt) return
    const target = availabilityPrompt.sessionId && document.getElementById(sessionDirectoryAnchor(forum.id, availabilityPrompt.sessionId))
    setAvailabilityPrompt(null)
    clearError()
    if (target) requestAnimationFrame(() => target.focus())
    else restorePoint(availabilityPrompt.returnTo)
  }

  function finishIdentity(actorId: string) {
    if (!identityDialog) return
    const { resume, action, interest, returnTo, planEdition } = identityDialog
    setIdentityDialog(null)
    if (resume) {
      if (!dialog) dialogTrigger.current = returnTo.trigger
      setDialog(resume)
    } else restorePoint(returnTo)
    if (interest) void saveInterest(interest, true, returnTo, actorId)
    if (action) void dispatch(action.command, action.editionId, undefined, actorId)
    if (planEdition) void openPlan(actorId)
  }

  async function openPlan(actorId: string) {
    if (openingPlan.current) return
    const startRoute = currentRoute.current
    openingPlan.current = true
    setPlanningEdition(true)
    clearError()
    try {
      const id = await planEdition(actorId)
      if (id && currentRoute.current === startRoute) navigate(forum.id, id, 'organizer')
    } finally {
      openingPlan.current = false
      setPlanningEdition(false)
    }
  }

  function promptForAvailability(result: NonNullable<Awaited<ReturnType<typeof setInterest>>>, returnTo: ReturnPoint, sessionId?: string) {
    if (!result.actorId || prompted.current || hasAvailabilityAnswerSoon(result.data.availability, result.actorId, zone)) return
    const currentForum = result.data.forums.find(item => item.id === forum.id)
    if (!currentForum || !forumAvailabilityParticipants(currentForum, result.data.events).includes(result.actorId)) return
    prompted.current = true
    setAvailabilityPrompt({ actorId: result.actorId, returnTo, sessionId })
  }

  async function saveInterest(sessionId: string, interested: boolean, returnTo: ReturnPoint, actorId: string) {
    if (savingInterests.current.has(sessionId)) return
    savingInterests.current.add(sessionId)
    const startRoute = currentRoute.current
    try {
      const result = await setInterest({ type: 'forum-interest', forumId: forum.id, sessionId, interested }, actorId)
      if (result && interested && currentRoute.current === startRoute && currentActor.current === result.actorId) {
        promptForAvailability(result, returnTo)
      }
    } finally {
      savingInterests.current.delete(sessionId)
    }
  }

  function toggleInterest(sessionId: string, trigger?: HTMLElement) {
    const point = returnPoint(trigger)
    if (actor) {
      const session = forum.sessions.find(item => item.id === sessionId)
      if (!session || session.ownerId === actor.id) return
      void saveInterest(sessionId, !session.interested.includes(actor.id), point, actor.id)
    } else {
      clearError()
      setIdentityDialog({ returnTo: point, interest: sessionId })
    }
  }

  async function submitProposal(command: ProposalCommand) {
    const startRoute = currentRoute.current
    const point = returnPoint(dialogTrigger.current ?? undefined)
    const result = await saveProposal(command)
    if (!result || currentRoute.current !== startRoute || currentActor.current !== result.actorId) return false
    setDirectoryRevision(revision => revision + 1)
    const sessionId = command.type === 'forum-submit'
      ? result.data.forums.find(item => item.id === command.forumId)?.sessions.at(-1)?.id : undefined
    promptForAvailability(result, point, sessionId)
    return true
  }

  function chooseSlot(editionId: string, proposalId?: string, slotId?: string) {
    const edition = editions.find(item => item.id === editionId)
    if (!actor || !edition || !isBookingOpen(edition, Date.now())) return
    const owned = forum.sessions.filter(session => session.ownerId === actor.id &&
      (activeBooking(edition, session.id, now) || canBookProposal(editions, edition, session.id, now)))
    if (!owned.length || (proposalId && !owned.some(session => session.id === proposalId))) return
    if (page !== 'programme' || event?.id !== editionId) navigate(forum.id, editionId, 'programme')
    else if (dialog) {
      dialogTrigger.current = null
      activeBookingDialog.current = null
      setDialog(null)
    }
    clearError()
    setSavedBooking(null)
    setSelectedBooking({ editionId, actorId: actor.id, sessionId: proposalId ?? null, slotId })
  }
  function releaseSlot(slotId: string, sessionId: string) {
    if (!event || !actor || !isBookingOpen(event, Date.now())) return
    const session = forum.sessions.find(item => item.id === sessionId && item.ownerId === actor.id)
    const currentSlotId = activeBooking(event, sessionId, Date.now())?.slotId
    if (!session || currentSlotId !== slotId) return
    setSavedBooking(null)
    openDialog({ kind: 'booking', action: 'release', editionId: event.id, actorId: actor.id, slotId, sessionId, currentSlotId })
  }
  function reviewNewBooking(context: SlotBookingContext, sessionId: string, fromChoices = false) {
    openDialog({ ...context, kind: 'booking', action: 'book', sessionId, currentSlotId: null, fromChoices })
  }
  function bookSlot(slotId: string, sessionId?: string) {
    if (!bookingEvent || !actor || !isBookingOpen(bookingEvent, Date.now())) return
    const slot = bookingEvent.published.slots.find(item => item.id === slotId)
    if (!slot) return
    const context = { editionId: bookingEvent.id, actorId: actor.id, slotId }
    const instant = Date.now()
    let next: BookingStep
    if (sessionId) {
      const currentSlotId = activeBooking(bookingEvent, sessionId, instant)?.slotId
      if (!currentSlotId || currentSlotId === slotId) return
      next = { ...context, kind: 'booking', action: 'book', sessionId, currentSlotId }
      if (bookingReviewProblem(bookingEvent, actor.id, next, instant, editions)) return
    } else {
      const candidates = proposalsForSlot(bookingEvent, actor.id, slotId, instant, editions)
      next = candidates.length === 1 ? { ...context, kind: 'booking', action: 'book', sessionId: candidates[0].id, currentSlotId: null }
        : { ...context, kind: 'booking-choices' }
      if (!candidates.length) {
        openDialog(next)
        return
      }
    }
    setSavedBooking(null)
    openDialog(slotAvailability(availability, actor.id, slot) === 'available' ? next : { ...context, kind: 'booking-availability', slot, next })
  }
  async function makeSlotAvailable(prompt: BookingAvailabilityDialog, edition: ForumEvent) {
    if (activeBookingDialog.current !== prompt || bookingAvailabilityProblem(edition, prompt, Date.now(), editions)) return
    const { start, end } = prompt.slot
    const saved = await editAvailability({ type: 'edit-availability', ranges: [{ start, end }], status: 'available' }, prompt.actorId)
    if (saved && activeBookingDialog.current === prompt) openDialog({ ...prompt, advance: true })
  }
  function continueBooking(prompt: BookingAvailabilityDialog, edition: ForumEvent) {
    if (activeBookingDialog.current !== prompt || bookingAvailabilityProblem(edition, prompt, Date.now(), editions) ||
      slotAvailability(availability, prompt.actorId, prompt.slot) !== 'available') return
    openDialog(prompt.next)
  }
  async function confirmBooking(review: BookingDialog, edition: ForumEvent) {
    if (activeBookingDialog.current !== review || bookingReviewProblem(edition, actor?.id ?? null, review, Date.now(), editions)) return
    const proposal = edition.sessions.find(session => session.id === review.sessionId)
    if (!proposal) return
    const command: Command = review.action === 'release'
      ? { type: 'release', sessionId: review.sessionId }
      : { type: 'book', sessionId: review.sessionId, slotId: review.slotId, unplannedOnly: review.currentSlotId ? undefined : true }
    const saved = await dispatch(command, review.editionId, {
      actorId: review.actorId, sessionId: review.sessionId, slotId: review.currentSlotId,
    })
    if (!saved || activeBookingDialog.current !== review) return
    const message = review.action === 'release' ? `Slot released for “${proposal.title}”.`
      : review.currentSlotId ? `“${proposal.title}” moved to this slot.` : `“${proposal.title}” is booked.`
    dialogTrigger.current = null
    activeBookingDialog.current = null
    setDialog(null)
    setSelectedBooking(null)
    setSavedBooking({ editionId: review.editionId, actorId: review.actorId, slotId: review.slotId, message })
  }
  const selectSession = (id: string, focus?: 'comments') => openDialog({ kind: 'session', id, focus })
  const setSwap = (editionId: string, sessionId: string, slotId: string, open: boolean) =>
    dispatch({ type: 'set-swap', sessionId, slotId, open }, editionId)
  const programmeActions = {
    selectSession: (id: string, focus?: 'comments', slotId?: string) => openDialog({ kind: 'session', id, focus, editionId: event?.id, slotId }),
    selectPosterSlot: (selection: PosterSlotSelection) => {
      if (event) openDialog({ kind: 'posters', editionId: event.id, selection })
    },
    bookSlot,
    releaseSlot,
    setSwap: (sessionId: string, slotId: string, open: boolean) => event ? setSwap(event.id, sessionId, slotId, open) : Promise.resolve(false),
    chooseSlot: (sessionId?: string, slotId?: string) => { if (event) chooseSlot(event.id, sessionId, slotId) },
    exitBooking: () => {
      setSelectedBooking(null)
      clearError()
    },
    requestSlots: (sessionId?: string) => {
      if (event) openDialog({ kind: 'request', editionId: event.id, sessionId, actorId: sessionId ? actor?.id : undefined })
    },
    identify: () => identify(),
  }
  const selectEdition = (id: string) => navigate(forum.id, id, page)
  const zoneControl = page !== 'organizer' && <TimeZonePicker zone={zone} deviceZone={deviceZone} onChange={chooseDisplayZone} />
  const editionPage = page === 'programme' || page === 'agenda' || page === 'organizer'
  const editionOptions = page === 'organizer' ? organizerEditions : editions
  function linkTo(destination: Page, editionId: string | null) {
    return {
      href: editionHref(forum.id, editionId, destination),
      onClick(click: MouseEvent<HTMLAnchorElement>) {
        if (click.defaultPrevented || click.button !== 0 || click.altKey || click.ctrlKey || click.metaKey || click.shiftKey) return
        click.preventDefault()
        navigate(forum.id, editionId, destination)
      },
    }
  }
  const pageLink: PageLink = destination => {
    const keepEdition = (page === 'programme' || page === 'agenda') && (destination === 'programme' || destination === 'agenda') ||
      (page === 'organizer' && destination === 'organizer')
    return linkTo(destination, keepEdition ? requestedEdition?.id ?? null : null)
  }
  const discussionAction = (edition: ForumEvent) => <EditionDiscussionButton edition={edition}
    open={() => openDialog({ kind: 'edition-discussion', editionId: edition.id })} />
  let frontDoorAction: ReactNode
  const planButton = <button type="button" className="forum-button" aria-haspopup={actor ? undefined : 'dialog'} disabled={planningEdition} onClick={() => {
    if (actor) void openPlan(actor.id)
    else {
      clearError()
      setIdentityDialog({ planEdition: true, returnTo: returnPoint() })
    }
  }}>Plan an edition</button>
  if (page === 'organizer' && event?.phase !== 'gathering') frontDoorAction = planButton
  if (page === 'sessions' && activeEdition) {
    const link = editionStage(activeEdition, now) === 'live' ? venueLink(activeEdition.meetingUrl) : null
    if (editionStage(activeEdition, now) === 'live') {
      frontDoorAction = <>
        {link ? <a className="forum-button" href={link} target="_blank" rel="noreferrer">Join conference</a>
          : <a className="forum-button" {...pageLink('programme')}>View programme</a>}
        {discussionAction(activeEdition)}
      </>
    } else if (canChooseNextSlot) {
      frontDoorAction = <button type="button" className="forum-button" onClick={() => chooseSlot(activeEdition.id)}>Choose a slot</button>
    } else frontDoorAction = <a className="forum-button" {...pageLink('programme')}>View programme</a>
  } else if (page === 'sessions' && draftEdition) {
    frontDoorAction = <a className="forum-button" {...linkTo('organizer', draftEdition.id)}>{draftEdition.phase === 'gathering' ? 'Choose a date' : 'Continue planning'}</a>
  } else if (page === 'sessions') {
    frontDoorAction = <>
      {!actor && <a className="forum-button" {...pageLink('availability')}>Share availability</a>}
      {planButton}
    </>
  }
  const programmePanels = event && bookingEvent && {
    ...panels, ...programmeActions, event, toggleInterest, availability, bookingSelection, bookingResult,
    bookingEvent, forumSessions: forum.sessions, editions, now,
  }
  const saved = actor ? forum.sessions.filter(session => session.interested.includes(actor.id)) : []
  const availabilityProps = { actor, availability, participantIds, zone, editAvailability, signIn: () => identify() }

  return (
    <div className="forum-app">
      <header className="forum-top">
        <div className="forum-wrap forum-top-inner">
          <div className="forum-top-controls">
            {showForums && <ForumPicker forums={forums} currentForumId={forum.id} forumHref={id => editionHref(id, null, 'sessions')}
              selectForum={id => navigate(id, null, 'sessions')}
              openCreate={() => actor ? openDialog({ kind: 'create-forum' }) : identify({ kind: 'create-forum' })} />}
            {renderHeaderControl?.({ actor, profiles, selectProfile: signIn })}
            {editionPage && editionOptions.length > 1 && <ContextPicker label="Choose edition" options={editionOptions} current={event?.id} select={selectEdition} {...{ now, zone, labelEdition }} />}
          </div>
          <div className="forum-top-controls forum-top-account">
            <EditionInvites editions={page === 'sessions' && canChooseNextSlot ? invitations.filter(edition => edition !== activeEdition) : invitations}
              {...{ labelEdition }} open={chooseSlot} />
            <AccountPicker actor={actor} identify={() => identify()} signOut={canSignOut ? () => {
              if (signOut() && page === 'organizer') navigate(forum.id, null, 'sessions')
            } : undefined} />
          </div>
        </div>
      </header>
      <div className="forum-wrap">
        <EventHeading {...{ forum, page, now, zone }} event={headingEdition} title={headingEdition ? labelEdition(headingEdition) : undefined} action={frontDoorAction}
          zoneDisplay={editionPage && (zoneControl || 'Schedule time zone · UTC')}
          unplanned={page === 'sessions' ? waiting : undefined} />
        <div className="forum-workspace">
          <EventNavigation {...{ page, canOrganize, pageLink }} />
          <main className="forum-main">
            {error && !dialog && !identityDialog && !availabilityPrompt && <ForumError error={error} clearError={clearError} />}
            {renderPageNotice?.({ page, data, event: page === 'sessions' ? headingEdition ?? editions[0] ?? null : event, pageLink, refresh })}
            {page === 'sessions' && <>
              <SessionDirectory key={`${forum.id}/${directoryRevision}`} {...panels} {...{ forum, editions, now, selectSession, toggleInterest, chooseSlot }}
                selectedEdition={activeEdition}
                submit={() => actor ? openDialog({ kind: 'submit' }) : identify({ kind: 'submit' })}
                programmeHref={(editionId, id, slotId) => `#${programmeSessionAnchor(editionId, id, slotId)}`}
              />
            </>}
            {page === 'programme' && (programmePanels
              ? <Programme key={JSON.stringify([programmePanels.event.id, sessionId, slotId])} {...programmePanels}
                editionDiscussion={discussionAction(programmePanels.event)} focusSession={requestedEdition ? sessionId : null} focusSlot={requestedEdition ? slotId : null} />
              : <p className="forum-empty">The programme will appear here after an edition is published.</p>)}
            {page === 'agenda' && (programmePanels
              ? <Programme key={`${programmePanels.event.id}-agenda`} {...programmePanels} agenda />
              : <section aria-label="My agenda">
                {!actor && <button type="button" className="forum-button" onClick={() => identify()}>Sign in to see your agenda</button>}
                {actor && (saved.length > 0
                  ? <SavedProposals sessions={saved} {...{ actor, selectSession, toggleInterest }} />
                  : <p className="forum-empty">Your agenda has no saved sessions.</p>)}
              </section>)}
            {page === 'availability' && <Availability {...availabilityProps} zonePicker={zoneControl} />}
            {page === 'organizer' && event && <Organizer key={event.id} {...{ event, forum, profiles, availability, actor, dispatch, participantIds, now }} editions={editions} />}
          </main>
        </div>
      </div>
      {dialog?.kind === 'submit' && actor && <Modal title="Propose a session" close={closeDialog}>
        {error && <ForumError error={error} clearError={clearError} />}
        <SessionForm actor={actor} submitProposal={proposal =>
          submitProposal({ type: 'forum-submit', forumId: forum.id, ...proposal })} close={closeDialog} />
      </Modal>}
      {showForums && dialog?.kind === 'create-forum' && actor && <Modal key={actor.id} title="Create a forum" close={closeDialog}>
        {error && <ForumError error={error} clearError={clearError} />}
        <CreateForumForm create={async (title, description) => {
          const startRoute = currentRoute.current
          const id = await createForum(title, description)
          if (id && currentRoute.current === startRoute) navigate(id, null, 'sessions')
        }} />
      </Modal>}
      {originalSession && actor && <Modal title="Offer a rerun" close={closeDialog}>
        {error && <ForumError error={error} clearError={clearError} />}
        <SessionForm actor={actor} initial={originalSession} submitProposal={proposal =>
          submitProposal({ type: 'offer-rerun', forumId: forum.id, sessionId: originalSession.id, ...proposal })} close={closeDialog} />
      </Modal>}
      {dialog?.kind === 'edition-discussion' && dialogEdition && <Modal title={`${labelEdition(dialogEdition)} discussion`} close={closeDialog}>
        {error && <ForumError error={error} clearError={clearError} />}
        <EditionDiscussion edition={dialogEdition} {...{ profiles, actor, now, zone }} identify={() => identify(dialog)} post={postEditionComment} />
      </Modal>}
      {slotPrompt && bookingEvent && <Modal key={slotPrompt.showCalendar ? 'booking-calendar' : 'booking-availability'} close={closeDialog}
        title={slotPrompt.showCalendar ? 'Update my availability' : bookingAvailabilityTitle(personalSlotStatus)}>
        {error && <ForumError error={error} clearError={clearError} />}
        <BookingAvailability event={bookingEvent} slot={slotPrompt.slot} zone={zone} status={personalSlotStatus} problem={slotPromptProblem}
          calendar={slotPrompt.showCalendar && <Availability {...availabilityProps} compact focusedSlot={slotPrompt.slot} />}
          update={() => openDialog({ ...slotPrompt, showCalendar: true })} makeAvailable={() => makeSlotAvailable(slotPrompt, bookingEvent)}
          next={() => continueBooking(slotPrompt, bookingEvent)} back={closeDialog} />
      </Modal>}
      {bookingDialog && bookingDialog.kind !== 'booking-availability' && bookingEvent && <Modal key={bookingDialog.kind} close={closeDialog}
        title={bookingDialog.kind === 'booking-choices' ? 'Which session will you present?' :
          bookingDialog.action === 'release' ? 'Release booking' : 'Review slot'}>
        {error && <ForumError error={error} clearError={clearError} />}
        {bookingDialog.kind === 'booking-choices' ? <SlotBookingChoices event={bookingEvent} zone={zone} slotId={bookingDialog.slotId}
          proposals={proposalsForSlot(bookingEvent, bookingDialog.actorId, bookingDialog.slotId, now, editions)}
          preferredId={bookingSelection?.sessionId} choose={sessionId => reviewNewBooking(bookingDialog, sessionId, true)} /> :
          <SlotBooking event={bookingEvent} actorId={bookingDialog.actorId} {...{ availability, editions, now, zone }}
            review={bookingDialog} confirm={() => confirmBooking(bookingDialog, bookingEvent)}
            backLabel={bookingDialog.fromChoices ? 'Back to sessions' : 'Back to Programme'}
            back={bookingDialog.fromChoices ? () => openDialog({ kind: 'booking-choices', editionId: bookingDialog.editionId,
              actorId: bookingDialog.actorId, slotId: bookingDialog.slotId }) : closeDialog} />}
      </Modal>}
      {dialog?.kind === 'request' && dialogEdition && (!dialog.actorId || dialog.actorId === actor?.id) && <Modal title="Request more slots" close={closeDialog}>
        {error && <ForumError error={error} clearError={clearError} />}
        {dialog.sessionId && <p>Proposal · <strong>{forum.sessions.find(session => session.id === dialog.sessionId)?.title}</strong></p>}
        <SlotRequest event={dialogEdition} actor={actor} now={now} sessionId={dialog.sessionId} vote={async (choice: SlotRequestChoice | null) => {
          const command = { type: 'request-slots', choice, sessionId: choice ? dialog.sessionId : undefined } as const
          if (actor) return dispatch(command, dialogEdition.id)
          identify(dialog, { command, editionId: dialogEdition.id })
          return false
        }} />
        {bookingSelection && <button type="button" className="forum-button subtle booking-request-back" onClick={closeDialog}>Back to Programme</button>}
      </Modal>}
      {dialog?.kind === 'posters' && dialogEdition && <Modal title="Poster slot" close={closeDialog}>
        {error && <ForumError error={error} clearError={clearError} />}
        <PosterSlot {...panels} event={dialogEdition} selection={dialog.selection} {...{ now, toggleInterest }}
          setSwap={(id, slotId, open) => setSwap(dialogEdition.id, id, slotId, open)}
          manageBooking={id => chooseSlot(dialogEdition.id, id, dialog.selection.slotId)}
          openSession={(id, focus) => openDialog({ kind: 'session', id, focus, editionId: dialogEdition.id,
            slotId: dialog.selection.slotId, posterSlot: { ...dialog.selection, focusSessionId: id } })} />
      </Modal>}
      {focusedSession && <Modal key={focusedSession.id} title={focusedSession.title} close={closeDialog}
        sessionFocus={dialog?.kind === 'session' ? dialog.focus ?? 'title' : 'title'}>
        {error && <ForumError error={error} clearError={clearError} />}
        {dialog?.kind === 'session' && dialogEdition && dialog.posterSlot && <div className="session-modal-back">
          <button type="button" className="session-thread-jump" onClick={() =>
            openDialog({ kind: 'posters', editionId: dialogEdition.id, selection: dialog.posterSlot! })}>Back to posters</button>
        </div>}
        <SessionDetails {...panels} booking={focusedBooking || undefined} bookingEditionLabel={focusedBooking ? labelEdition(focusedBooking.edition) : undefined}
          session={focusedSession} {...{ status, toggleInterest, previousRun, rerun, selectSession, now }}
          bookingAction={bookingEdition && actor?.id === focusedSession.ownerId ? {
            label: activeBooking(bookingEdition, focusedSession.id, now) ? 'Manage booking' : 'Choose a slot',
            run: () => chooseSlot(bookingEdition.id, focusedSession.id),
          } : undefined}
          pastActions={dialog?.kind === 'session' && status === 'Past' && focusedBooking && !focusedBooking.booking.missed &&
            Date.parse(focusedBooking.slot.end) <= now && actor?.id === focusedSession.ownerId && !rerun ? {
              offerRerun: () => openDialog({ kind: 'rerun', original: dialog }),
              markMissed: () => dispatch({ type: 'mark-missed', forumId: forum.id, sessionId: focusedSession.id,
                editionId: focusedBooking.edition.id, slotId: focusedBooking.slot.id }),
            } : undefined}
          onConfirmPanelSpeakers={focusedSession.panelSpeakers && actor?.id === focusedSession.ownerId
            ? speakerCredits => dispatch({ type: 'forum-confirm-panel-speakers', forumId: forum.id, sessionId: focusedSession.id, speakerCredits })
            : undefined}
          identify={() => { if (dialog?.kind === 'session') identify({ ...dialog, focus: 'compose' }) }}
          postComment={text => dispatch({ type: 'forum-comment', forumId: forum.id, sessionId: focusedSession.id, text })} />
      </Modal>}
      {identityDialog && <Modal title="Sign in" close={closeIdentity}>
        {error && <ForumError error={error} clearError={clearError} />}
        {renderSignIn?.({ actor, profiles, selectProfile: id => {
          if (!signIn(id)) return false
          finishIdentity(id)
          return true
        }, signInWith: async resolveProfile => {
          const routeAtSignIn = currentRoute.current
          const id = await signInWith(resolveProfile)
          if (!id) return false
          if (currentRoute.current === routeAtSignIn) finishIdentity(id)
          return true
        } })}
      </Modal>}
      {availabilityPrompt && actor?.id === availabilityPrompt.actorId && <Modal title="When could you join?" close={closeAvailabilityPrompt}>
        {error && <ForumError error={error} clearError={clearError} />}
        <p className="forum-bookmark-availability-copy">Share your availability to help the organizers pick a date.</p>
        <Availability {...availabilityProps} zonePicker={zoneControl} compact />
        <div className="forum-form-actions forum-bookmark-availability-actions">
          <button type="button" className="forum-button primary" onClick={closeAvailabilityPrompt}>Done</button>
          <button type="button" className="forum-button subtle" onClick={closeAvailabilityPrompt}>Later</button>
        </div>
      </Modal>}
    </div>
  )
}
