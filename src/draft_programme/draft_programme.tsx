import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { draftMatches, previewProgramme } from './preview_programme'
import { mainRoom, roomsRequiringDestinations } from './configure_rooms'
import { formats } from '../open_forum/model'
import type { Availability } from '../share_availability/model'
import type { Forum, Format, Session } from '../open_forum/model'
import type { ForumEvent, Room, Round, Slot } from '../view_programme/model'
import { indexPlannerAvailability } from './check_planner_availability'
import { conferenceTimeZone, formatTime } from '../time'
import { AvailabilityHeatmap } from '../share_availability/view_availability_heatmap'
import { categoryName } from '../shared/category_label'
import { DraftItemEditor } from './edit_draft_item'
import { DraftTimetable } from './view_draft_timetable'
import type { DraftSelection } from './view_draft_timetable'
import { draftChoices, draftProblem, isoDay, utcDay } from './find_draft_item'
import type { DraftItem } from './find_draft_item'
import { Icon } from '../shared/icon'
import { indexAvailability, intervalLabel } from '../share_availability/measure_availability'
import { PlannerAvailabilityCount } from './view_planner_availability'
import { distinctDestination } from '../view_programme/view_programme'
import type { ForumPanelProps } from '../open_forum/props'
import { editionStage, publicationProblem } from '../plan_edition/edition_stage'
import { venueLink } from '../plan_edition/edition_venue'
import './draft_programme.css'

type Dispatch = ForumPanelProps['dispatch']
type RoomEditor = { room?: Room; format?: Format }

function SaveVenueField({ label, value, kind, placeholder, save }: {
  label: string
  value: string
  kind: 'text' | 'url'
  placeholder: string
  save: (value: string) => Promise<boolean>
}) {
  const [input, setInput] = useState(value)
  const [pending, setPending] = useState(false)
  const next = kind === 'url' ? venueLink(input) : input.trim()

  async function submit(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault()
    if (pending || next === null || next === value) return
    setPending(true)
    try {
      if (await save(next)) setInput(next)
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit} className="organizer-venue-row">
      <label className="organizer-field">
        <span>{label}</span>
        <input type={kind} value={input} required={kind === 'url'} placeholder={placeholder} onChange={change => setInput(change.target.value)} />
      </label>
      <button type="submit" className="organizer-secondary" disabled={pending || next === null || next === value} aria-label={`Save ${label}`}>Save</button>
    </form>
  )
}

function Venue({ event, live, dispatch }: { event: ForumEvent; live: boolean; dispatch: Dispatch }) {
  const requiredRooms = roomsRequiringDestinations(event)
  const rooms = event.rooms.filter((room) => requiredRooms.has(room.id))
  const link = venueLink(event.meetingUrl)

  return (
    <section className="organizer-section" aria-labelledby="venue-heading">
      <h2 id="venue-heading">Venue</h2>
      {live ? (
        <>
          {link && <div><a className="forum-button primary" href={link} target="_blank" rel="noreferrer">Join conference</a></div>}
          <ul className="organizer-list">
            {rooms.map((room) => {
              const destination = distinctDestination(room)
              return <li key={room.id}><strong>{room.name}</strong>{destination && <span>{destination}</span>}</li>
            })}
          </ul>
        </>
      ) : (
        <>
          <p className="organizer-hint">Booking closes and attendees get the meeting link at the scheduled opening.</p>
          <SaveVenueField label="Shared meeting link" kind="url" placeholder="https://…" value={event.meetingUrl} save={url => dispatch({ type: 'meeting', url })} />
          {rooms.length > 0 && <details className="organizer-disclosure">
            <summary>Venue room names</summary>
            <div className="organizer-venue-rows">
              <p className="organizer-hint">Leave a name blank to use the programme’s room name.</p>
              {rooms.map(room => <SaveVenueField key={room.id} label={room.name} kind="text" placeholder={room.name} value={room.destination}
                save={destination => dispatch({ type: 'map-room', roomId: room.id, destination })} />)}
            </div>
          </details>}
        </>
      )}
    </section>
  )
}

function SlotRequests({ event, forumSessions, addSlots, pending }: {
  event: ForumEvent
  forumSessions: Session[]
  addSlots?: () => void
  pending: boolean
}) {
  const requests = event.slotRequests ?? []
  const requestedIds = new Set(requests.map(request => request.sessionId))
  const requestedSessions = forumSessions.filter(session => requestedIds.has(session.id))

  return (
    <section className="organizer-section" aria-labelledby="slot-requests-heading">
      <div className="organizer-section-heading">
        <h2 id="slot-requests-heading" tabIndex={-1}>Requests for more slots</h2>
        {addSlots && <button className="organizer-secondary" type="button" disabled={pending} onClick={addSlots}>Add slots</button>}
      </div>
      <dl className="organizer-request-totals">
        <div><dt>More time</dt><dd>{requests.filter(request => request.choice === 'time').length}</dd></div>
        <div><dt>More parallel rooms</dt><dd>{requests.filter(request => request.choice === 'rooms').length}</dd></div>
      </dl>
      {requestedSessions.length > 0 && (
        <ul className="organizer-list" aria-label="Requested proposals">
          {requestedSessions.map(session => <li key={session.id}><strong>{session.title}</strong><span>{categoryName(session.format)}</span></li>)}
        </ul>
      )}
    </section>
  )
}

function suggestedRoomName(rooms: Room[], kind: Room['kind']) {
  const names = new Set(rooms.map(room => room.name.trim().toLowerCase()))
  if (kind === 'room' && !rooms.some(room => room.kind === 'room') && !names.has('main stage')) return 'Main stage'
  if (kind === 'poster-hall' && !names.has('poster hall')) return 'Poster hall'
  const base = kind === 'room' ? 'Room' : 'Poster hall'
  let number = kind === 'room' ? 1 : 2
  while (names.has(`${base} ${number}`.toLowerCase())) number++
  return `${base} ${number}`
}

function RoomForm({ event, room, format, onCancel, busy, splitting, onSave }: RoomEditor & {
  event: ForumEvent
  onCancel: () => void
  busy: boolean
  splitting: boolean
  onSave: (room: Room) => void
}) {
  const [kind, setKind] = useState<Room['kind']>(room?.kind ?? (format === 'poster' ? 'poster-hall' : 'room'))
  const [name, setName] = useState(room?.name ?? suggestedRoomName(event.rooms, kind))
  const [error, setError] = useState('')

  function saveRoom(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault()
    if (busy) return
    const fields = new FormData(submission.currentTarget)
    const next: Room = room ? { ...room, name } : {
      id: crypto.randomUUID(),
      name,
      formats: kind === 'poster-hall' ? ['poster'] : formats.filter(format => fields.getAll('formats').includes(format)),
      kind,
      destination: '',
    }
    if (!next.name.trim() || !next.formats.length) {
      setError('Enter a room name and enable a format.')
      return
    }
    setError('')
    onSave(next)
  }

  return (
    <form className="organizer-form" onSubmit={saveRoom}>
      <fieldset className="organizer-room-fields" disabled={busy}>
        <label className="organizer-field">
          <span>Room name</span>
          <input data-organizer-focus type="text" value={name} required onChange={change => setName(change.currentTarget.value)} onFocus={focus => focus.currentTarget.select()} />
        </label>
        {!room && !format && <fieldset className="organizer-checkboxes">
          <legend>Room type</legend>
          {(['room', 'poster-hall'] as const).map(next => <label key={next}>
            <input type="radio" name="room-kind" value={next} checked={kind === next} onChange={() => {
              if (name === suggestedRoomName(event.rooms, kind)) setName(suggestedRoomName(event.rooms, next))
              setKind(next)
            }} />
            {next === 'room' ? 'Room' : 'Poster hall'}
          </label>)}
        </fieldset>}
        {!room && kind === 'room' && (
          <fieldset className="organizer-checkboxes">
            <legend>Formats</legend>
            {formats.filter(candidate => candidate !== 'poster').map(candidate => (
              <label key={candidate}><input type="checkbox" name="formats" value={candidate} defaultChecked required={candidate === format} />{categoryName(candidate)}</label>
            ))}
          </fieldset>
        )}
      </fieldset>
      {error && <p className="organizer-error" role="alert">{error}</p>}
      <div className="organizer-actions">
        <button type="submit" className="organizer-primary" disabled={busy}>{splitting ? 'Create room and split' : 'Save room'}</button>
        <button type="button" className="organizer-text-button" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  )
}

function Rooms({ event, locked, rename }: {
  event: ForumEvent
  locked: boolean
  rename: (room: Room, anchor: HTMLElement) => void
}) {
  const main = mainRoom(event)
  const published = event.phase === 'extension' ? roomsRequiringDestinations(event) : new Set<string>()
  return (
    <details className="organizer-disclosure">
      <summary>Rooms</summary>
      {event.rooms.length ? (
        <ul className="organizer-list">
          {event.rooms.map(room => (
            <li key={room.id}>
              <strong>{room.name}</strong>
              <span>{room.kind === 'poster-hall' ? 'Poster hall' : `${room.id === main?.id ? 'Main room · ' : ''}${room.formats.map(categoryName).join(', ')}`}</span>
              {!published.has(room.id) && <button type="button" className="organizer-text-button" disabled={locked}
                aria-label={`Rename ${room.name}`} aria-haspopup="dialog" onClick={event => rename(room, event.currentTarget)}>Rename</button>}
            </li>
          ))}
        </ul>
      ) : <p className="scheduler-empty">No rooms yet.</p>}
    </details>
  )
}

function OrganizerDialog({ title, anchor, roomMode, selection, busy, close, children }: {
  title: string
  anchor: HTMLElement
  roomMode: boolean
  selection?: DraftSelection
  busy: boolean
  close: () => void
  children: ReactNode
}) {
  const id = useId()
  const ref = useRef<HTMLDialogElement>(null)

  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    dialog.showModal()
    return () => dialog.close()
  }, [])

  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    function place() {
      if (!dialog) return
      const viewport = document.documentElement
      const bounds = anchor.getBoundingClientRect()
      const endBounds = selection?.endAnchor?.getBoundingClientRect()
      const width = dialog.offsetWidth
      const height = dialog.offsetHeight
      const center = selection?.pointer?.x ?? (bounds.left + bounds.right) / 2
      const left = Math.max(12, Math.min(selection ? center - width / 2 : bounds.left, viewport.clientWidth - width - 12))
      const above = Math.min(bounds.top, endBounds?.top ?? bounds.top) - 8
      const below = Math.max(bounds.bottom, endBounds?.bottom ?? bounds.bottom) + 8
      const lastTop = viewport.clientHeight - height - 12
      const fitsAbove = above - height >= 12
      const fitsBelow = below <= lastTop
      const nearTop = selection?.pointer !== undefined && selection.pointer.y < (above + below) / 2
      const placeAbove = fitsAbove ? nearTop || !fitsBelow : !fitsBelow && above >= viewport.clientHeight - below
      const top = Math.max(12, Math.min(placeAbove ? above - height : below, lastTop))
      dialog.style.setProperty('--editor-left', `${left}px`)
      dialog.style.setProperty('--editor-top', `${top}px`)
    }

    place()
    const initial = dialog.querySelector<HTMLElement>('[data-organizer-focus]:not([hidden] *)') ?? dialog.querySelector<HTMLElement>('h3')
    initial?.focus({ preventScroll: true })
    const observer = new ResizeObserver(place)
    observer.observe(dialog)
    window.addEventListener('resize', place)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', place)
    }
  }, [anchor, roomMode, selection])

  return (
    <dialog className="organizer-editor" data-compact={Boolean(selection) || undefined} ref={ref} aria-labelledby={id} onCancel={event => {
      event.preventDefault()
      if (!busy) close()
    }} onClick={click => { if (!busy && click.target === click.currentTarget) close() }}>
      <div className="organizer-editor-heading">
        <h3 id={id} tabIndex={-1}>{title}</h3>
        <button className="forum-icon-button" type="button" aria-label="Close editor" disabled={busy} onClick={close}><Icon name="close" /></button>
      </div>
      {children}
    </dialog>
  )
}

const dayLabel = new Intl.DateTimeFormat('en-GB', { timeZone: conferenceTimeZone, weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' })

function calendarDays(round: Round) {
  const days = new Set<number>()
  for (const item of [...round.slots, ...round.blocks]) {
    days.add(utcDay(Date.parse(item.start)))
    days.add(utcDay(Date.parse(item.end) - 1))
  }
  return [...days].sort((left, right) => left - right)
}

type DraftEditor = { item: DraftItem; anchor: HTMLElement; base: Round }
type OpenRoomEditor = RoomEditor & { anchor: HTMLElement; split?: Slot }

type UndoEdit = { before: Round; after: Round }

function DraftProgramme({ event, forum, editions, now, dispatch, availability, participantIds, onFinish }: {
  event: ForumEvent
  forum: Forum
  editions: ForumEvent[]
  now: number
  dispatch: Dispatch
  availability: Availability[]
  participantIds: string[]
  onFinish: (message: string) => void
}) {
  const initialTime = event.phase === 'planning' && event.planningStart ? Date.parse(event.planningStart) : undefined
  const [focusTime, setFocusTime] = useState(initialTime)
  const [monthOpen, setMonthOpen] = useState(initialTime === undefined)
  const [selection, setSelection] = useState<DraftSelection>()
  const [editor, setEditor] = useState<DraftEditor>()
  const [roomForm, setRoomForm] = useState<OpenRoomEditor>()
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  const [problem, setProblem] = useState('')
  const [undo, setUndo] = useState<UndoEdit>()
  const [meetingUrl, setMeetingUrl] = useState(event.meetingUrl)
  const creationCountsId = useId()
  const publishProblemId = useId()
  const meetingHelpId = useId()
  const saving = useRef(false)
  const calendarHeading = useRef<HTMLHeadingElement>(null)
  const extension = event.phase === 'extension'
  const { round, problems } = previewProgramme(event)
  const emptyExtension = extension && !event.draft.slots.length && !event.draft.blocks.length
  const blockedPublication = emptyExtension ? null : publicationProblem(extension ? event : { ...event, meetingUrl }, editions, now, round)
  const publicationProblems = emptyExtension ? [] : blockedPublication ? [...problems, blockedPublication] : problems
  const priorClosing = event.published.blocks.find(block => block.kind === 'closing')
  const closing = round.blocks.find(block => block.kind === 'closing')
  const closingMoved = extension && priorClosing && closing &&
    (Date.parse(priorClosing.start) !== Date.parse(closing.start) || Date.parse(priorClosing.end) !== Date.parse(closing.end))
  const day = focusTime === undefined ? undefined : utcDay(focusTime)
  const scheduledDays = calendarDays(round)
  const days = day !== undefined && !scheduledDays.includes(day)
    ? [...scheduledDays, day].sort((left, right) => left - right)
    : scheduledDays
  const availabilityIndex = useMemo(() => indexAvailability(availability, participantIds), [availability, participantIds])
  const plannerAvailability = useMemo(() => indexPlannerAvailability(forum, editions, availability, now), [forum, editions, availability, now])
  const locked = pending || selection !== undefined || editor !== undefined || roomForm !== undefined
  const canUndo = undo && draftMatches(event.draft, undo.after)
  const explicitClosing = extension && editor?.item && 'kind' in editor.item && editor.item.kind === 'closing'
  const choices = selection && draftChoices(event, selection.roomId, selection.start, selection.end)
  const creationCounts = selection && plannerAvailability.forSlot(selection.start, selection.end)

  function chooseDay(start: number, reveal = true) {
    setFocusTime(start)
    setMonthOpen(false)
    setProblem('')
    if (reveal) requestAnimationFrame(() => {
      const heading = document.getElementById(`organizer-day-${isoDay(start)}`)
      heading?.focus({ preventScroll: true })
      heading?.scrollIntoView({ block: 'start' })
    })
  }

  function closeSelection() {
    setSelection(undefined)
    setProblem('')
    restoreFocus(selection?.anchor)
  }

  function openSelection(next: DraftSelection) {
    setProblem('')
    const options = draftChoices(event, next.roomId, next.start, next.end)
    if (!options.slots.length && !options.blocks.length) {
      setProblem('Choose a free range or another room.')
      return
    }
    setSelection(next)
  }

  function restoreFocus(anchor?: HTMLElement, itemId?: string) {
    requestAnimationFrame(() => {
      const replacement = itemId && document.querySelector<HTMLElement>(`.draft-calendar-event[data-event-id="${CSS.escape(itemId)}"] button:not(:disabled)`)
      const target = anchor?.isConnected && !anchor.matches(':disabled') ? anchor : replacement || calendarHeading.current
      target?.focus({ preventScroll: true })
    })
  }

  function closeEditor() {
    setEditor(undefined)
    setRoomForm(undefined)
    setProblem('')
    restoreFocus(editor?.anchor ?? roomForm?.anchor, editor?.item.id)
  }

  function closeRoom() {
    setRoomForm(undefined)
    setProblem('')
    if (!editor) restoreFocus(roomForm?.anchor)
  }

  function openEditor(item: DraftItem, anchor: HTMLElement) {
    if (locked) return
    setProblem('')
    setEditor({ item, anchor, base: event.draft })
  }

  function openRoom(nextRoom: OpenRoomEditor) {
    setProblem('')
    setRoomForm(nextRoom)
  }

  async function saveDraft(updated: Round, expected: Round, error: string, newRoom?: Room) {
    if (saving.current) return false
    saving.current = true
    setPending(true)
    setProblem('')
    try {
      const saved = await dispatch({ type: 'draft', round: updated, expected, ...(newRoom ? { newRoom } : undefined) })
      if (!saved) setProblem(error)
      return saved
    } finally {
      saving.current = false
      setPending(false)
    }
  }

  async function changeDraft(item: DraftItem, action: 'add' | 'edit' | 'remove' | 'split', newRoom?: Room) {
    if (saving.current) return false
    const before = editor?.base ?? event.draft
    if (!draftMatches(event.draft, before)) {
      setProblem('The draft changed. Reopen the item to continue.')
      return false
    }
    if (action !== 'remove') {
      const updatedEvent = newRoom ? { ...event, rooms: [...event.rooms, newRoom] } : event
      const issue = draftProblem(updatedEvent, item)
      if (issue) {
        setProblem(issue)
        return false
      }
    }
    const updated = { slots: before.slots.filter(slot => slot.id !== item.id), blocks: before.blocks.filter(block => block.id !== item.id) }
    if (action !== 'remove') {
      if ('roomId' in item) updated.slots.push(item)
      else updated.blocks.push(item)
    }
    if (draftMatches(before, updated)) {
      closeEditor()
      return true
    }
    const saved = await saveDraft(updated, before, 'The draft could not be saved. Reopen the item and try again.', newRoom)
    if (!saved) return false
    const name = 'title' in item ? item.title : `${categoryName(item.format)} slot`
    const status = { add: 'added', edit: 'updated', remove: 'removed', split: 'split' }[action]
    setUndo({ before, after: updated })
    setMessage(`${name} ${status}.`)
    if (editor) closeEditor()
    if (selection) closeSelection()
    if (action === 'edit' && editor && utcDay(Date.parse(editor.item.start)) !== utcDay(Date.parse(item.start))) {
      const start = Date.parse(item.start)
      chooseDay(start)
    }
    return true
  }

  async function undoEdit() {
    if (!undo || !canUndo || locked) return
    if (await saveDraft(undo.before, undo.after, 'The draft changed before the edit could be undone.')) {
      setUndo(undefined)
      setMessage('Programme edit undone.')
      calendarHeading.current?.focus({ preventScroll: true })
    }
  }

  async function saveRoom(room: Room) {
    if (!roomForm || saving.current) return
    const split = roomForm.split
    if (split) {
      await changeDraft({ ...split, id: crypto.randomUUID(), roomId: room.id }, 'split', room)
      return
    }
    saving.current = true
    setPending(true)
    setProblem('')
    try {
      if (await dispatch({ type: 'room', room })) {
        setMessage(`${room.name.trim()} saved.`)
        closeRoom()
      } else setProblem('The room could not be saved.')
    } finally {
      saving.current = false
      setPending(false)
    }
  }

  async function finishRound(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault()
    if (locked || saving.current || publicationProblems.length) return
    saving.current = true
    setPending(true)
    setProblem('')
    try {
      if (await dispatch(emptyExtension ? { type: 'end-empty-extension' } : {
        type: 'publish', expected: event.draft, ...(extension ? {} : { meetingUrl }),
      })) {
        onFinish(emptyExtension ? 'Extension ended.' : extension ? 'Programme additions published.' : 'Programme published. Authors can now book slots.')
      } else setProblem(emptyExtension ? 'The extension could not be ended.' : 'The programme could not be published.')
    } finally {
      saving.current = false
      setPending(false)
    }
  }

  const dialogAnchor = editor?.anchor ?? roomForm?.anchor
  const pickerMonth = days[0] === undefined ? undefined : isoDay(day ?? days[0])
  const editorTitle = editor && ('title' in editor.item ? editor.item.title : `${categoryName(editor.item.format)} slot`)
  return (
    <>
      <section className="organizer-section organizer-draft" aria-labelledby="organizer-calendar-heading">
        <div className="organizer-section-heading">
          <h2 id="organizer-calendar-heading" ref={calendarHeading} tabIndex={-1}>{extension ? 'Programme additions' : 'Draft programme'}</h2>
          <div className="organizer-actions">
            {!monthOpen && <button type="button" className="organizer-secondary" disabled={locked} onClick={() => {
              setMonthOpen(true)
              requestAnimationFrame(() => document.getElementById('organizer-month-heading')?.focus())
            }}>Calendar</button>}
            {canUndo && <button type="button" className="organizer-secondary organizer-undo" title="Undo last programme edit" aria-label="Undo last programme edit"
              disabled={locked} onClick={() => void undoEdit()}><span aria-hidden="true">↶</span></button>}
            <button type="button" className="organizer-secondary" aria-haspopup="dialog" disabled={locked}
              onClick={event => openRoom({ anchor: event.currentTarget })}>Add room</button>
          </div>
        </div>
        {monthOpen && <div className="organizer-month">
          <h3 id="organizer-month-heading" tabIndex={-1}>Choose a UTC date</h3>
          <AvailabilityHeatmap {...{ availability, participantIds }} zone={conferenceTimeZone} initialDate={pickerMonth}
            scheduledDates={scheduledDays.map(isoDay)} disabled={locked} actionLabel="Edit programme on this day"
            onSelect={time => chooseDay(Date.parse(time))} />
        </div>}
        <p className="forum-sr-only" role="status">{message}</p>
        {!dialogAnchor && !selection && problem && <p className="organizer-error organizer-calendar-problem" role="alert">{problem}</p>}
        <div className="organizer-calendar-days">
          {days.map(date => {
            const dayId = `organizer-day-${isoDay(date)}`
            const plannerCaptionId = `${dayId}-counts`
            return <section key={date} aria-labelledby={dayId}>
              <header className="organizer-day-heading">
                <h3 id={dayId} tabIndex={-1}>{dayLabel.format(date)} <span>UTC</span></h3>
                <p id={plannerCaptionId}>Unplanned sessions · author free / total</p>
              </header>
              <DraftTimetable {...{ event, round, locked, availabilityIndex, plannerAvailability, plannerCaptionId, selection }} day={date} focusTime={date === day ? focusTime : undefined}
                onSelect={openSelection} onEdit={openEditor} onProblem={setProblem} onChange={item => void changeDraft(item, 'edit')} />
            </section>
          })}
        </div>
        {closingMoved && <p className="organizer-hint">
          Conclusion moves from {intervalLabel(priorClosing, conferenceTimeZone)} to {intervalLabel(closing, conferenceTimeZone)} UTC.
        </p>}
        <form className="organizer-draft-finish" onSubmit={finishRound}>
          {!extension && <div className="organizer-publication-venue">
            <label className="organizer-field">
              <span>Shared meeting link</span>
              <input type="url" value={meetingUrl} onChange={change => setMeetingUrl(change.currentTarget.value)}
                aria-describedby={meetingHelpId} placeholder="https://…" required disabled={pending} />
            </label>
            <p className="organizer-hint" id={meetingHelpId}>Attendees can join from the programme at the scheduled opening.</p>
          </div>}
          {publicationProblems.length > 0 && <ul className="organizer-draft-problems" id={publishProblemId}>
            {publicationProblems.map(problem => <li key={problem}>{problem}</li>)}
          </ul>}
          <button type="submit" className={emptyExtension ? 'organizer-secondary' : 'organizer-primary'}
            aria-describedby={publicationProblems.length ? publishProblemId : undefined} disabled={locked || publicationProblems.length > 0}>
            {emptyExtension ? 'End empty extension' : extension ? 'Publish additions' : 'Publish slots and invite authors'}
          </button>
        </form>
        {selection && choices && creationCounts && <OrganizerDialog anchor={selection.anchor} title="Add programme item" roomMode={false} selection={selection} busy={pending} close={closeSelection}>
          <p className="organizer-hint">{selection.end
            ? intervalLabel({ start: new Date(selection.start).toISOString(), end: new Date(selection.end).toISOString() }, conferenceTimeZone)
            : formatTime(new Date(selection.start).toISOString(), conferenceTimeZone)} UTC</p>
          <div className="draft-creation-options">
            {([['slots', event.rooms.find(room => room.id === selection.roomId)?.name], ['blocks', 'All rooms']] as const).map(([group, label]) =>
              choices[group].length > 0 && <div className="draft-creation-group" key={group} role="group" aria-label={label}
                aria-describedby={group === 'slots' ? creationCountsId : undefined}>
                <div className="draft-creation-label">
                  <span>{label}</span>
                  {group === 'slots' && <span id={creationCountsId}>Unplanned · author free / total</span>}
                </div>
                {choices[group].map((item, index) => {
                  const category = 'kind' in item ? item.kind : item.format
                  return <button type="button" key={category} data-category={category} data-organizer-focus={group === (choices.slots.length ? 'slots' : 'blocks') && index === 0 ? '' : undefined}
                    disabled={pending} onClick={() => void changeDraft({ ...item, id: crypto.randomUUID() }, 'add')}>
                    {categoryName(category)}
                    {(!selection.end || 'format' in item) && <span className="draft-creation-meta">
                      <small>{(Date.parse(item.end) - Date.parse(item.start)) / 60_000} min</small>
                      {'format' in item && <PlannerAvailabilityCount available={creationCounts[item.format]} total={plannerAvailability.waiting[item.format]} />}
                    </span>}
                  </button>
                })}
              </div>
            )}
          </div>
          {problem && <p className="organizer-error" role="alert">{problem}</p>}
        </OrganizerDialog>}
        {dialogAnchor && <OrganizerDialog anchor={dialogAnchor} title={roomForm ? roomForm.room ? 'Rename room' : roomForm.split ? 'Split into new room' : roomForm.format === 'poster' ? 'Add poster hall' : 'Add room' : editorTitle ?? 'Edit item'}
          roomMode={Boolean(roomForm)} busy={pending} close={roomForm ? () => closeRoom() : closeEditor}>
          {editor && <div hidden={Boolean(roomForm)}>
            <DraftItemEditor key={editor.item.id} event={event} item={editor.item} removable fixedKind={Boolean(explicitClosing)} busy={pending}
              onSave={item => void changeDraft(item, 'edit')} onRemove={() => void changeDraft(editor.item, 'remove')} onCancel={closeEditor}
              onAddRoom={(format, anchor) => openRoom({ format, anchor })}
              onSplit={room => {
                if ('roomId' in editor.item) void changeDraft({ ...editor.item, id: crypto.randomUUID(), roomId: room.id }, 'split')
              }}
              onSplitInNewRoom={(format, anchor) => {
                if ('roomId' in editor.item) openRoom({ format, anchor, split: editor.item })
              }} />
          </div>}
          {roomForm && <RoomForm event={event} {...roomForm} onCancel={closeRoom} busy={pending} splitting={Boolean(roomForm.split)}
            onSave={room => void saveRoom(room)} />}
          {problem && <p className="organizer-error" role="alert">{problem}</p>}
        </OrganizerDialog>}
      </section>
      <div className="organizer-support">
        <Rooms event={event} locked={locked} rename={(room, anchor) => openRoom({ room, anchor })} />
        {extension && <SlotRequests event={event} forumSessions={forum.sessions} pending={pending} />}
      </div>
    </>
  )
}

export function Organizer({ event, forum, editions, profiles, actor, dispatch, availability, participantIds, now }: Omit<ForumPanelProps, 'zone'> & {
  forum: Forum
  editions: ForumEvent[]
  availability: Availability[]
  participantIds: string[]
  now: number
}) {
  const [phasePending, setPhasePending] = useState(false)
  const [message, setMessage] = useState('')
  const revealCalendar = useRef(false)
  const canOrganize = Boolean(actor && event.organizerIds.includes(actor.id))
  const stage = editionStage(event, now)
  const editingProgramme = (stage === 'draft' && event.phase === 'planning') || (stage === 'confirmed' && event.phase === 'extension')
  const gathering = stage === 'draft' && event.phase === 'gathering'
  const booking = stage === 'confirmed' && event.phase === 'booking'
  const planningStart = event.phase === 'planning' ? event.planningStart : undefined
  const organizerNames = profiles.filter(profile => event.organizerIds.includes(profile.id)).map(profile => profile.name)

  useLayoutEffect(() => {
    if (!editingProgramme || !revealCalendar.current) return
    revealCalendar.current = false
    const heading = document.getElementById(planningStart ? `organizer-day-${planningStart.slice(0, 10)}` : 'organizer-calendar-heading')
    heading?.focus({ preventScroll: true })
    heading?.scrollIntoView({ block: 'start' })
  }, [editingProgramme, planningStart])

  async function advance(type: 'begin-planning' | 'begin-extension', time?: string) {
    if (phasePending) return
    revealCalendar.current = true
    setPhasePending(true)
    setMessage('')
    try {
      const saved = await dispatch(type === 'begin-planning' ? { type, planningStart: time } : { type })
      if (!saved) revealCalendar.current = false
    } finally {
      setPhasePending(false)
    }
  }

  function publishFeedback(message: string) {
    setMessage(message)
    requestAnimationFrame(() => document.getElementById('slot-requests-heading')?.focus())
  }

  return (
    <section className="scheduler-panel" aria-label="Organizer">
      {stage === 'past' ? (
        <p className="scheduler-empty">This edition has ended. <a href="#programme">View programme</a></p>
      ) : !canOrganize ? (
        <p className="scheduler-empty">{organizerNames.length ? `Switch to ${new Intl.ListFormat('en', { type: 'disjunction' }).format(organizerNames)} to manage this event.` : 'An organizer profile can manage this event.'}</p>
      ) : (
        <>
          {editingProgramme && <DraftProgramme key={event.phase} {...{ event, forum, editions, now, dispatch, availability, participantIds }}
            onFinish={publishFeedback} />}
          {gathering && <AvailabilityHeatmap {...{ availability, participantIds }} zone={conferenceTimeZone} disabled={phasePending}
            actionLabel="Start drafting" onSelect={time => void advance('begin-planning', time)} />}
          {booking && <>
            <p className="organizer-draft-message" role="status">{message}</p>
            <SlotRequests event={event} forumSessions={forum.sessions} pending={phasePending} addSlots={() => void advance('begin-extension')} />
          </>}
          {(stage === 'confirmed' || stage === 'live') && <Venue event={event} live={stage === 'live'} dispatch={dispatch} />}
        </>
      )}
    </section>
  )
}
