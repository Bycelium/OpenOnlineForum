import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { mainRoom, roomsRequiringDestinations } from '../core/actions'
import { formats } from '../core/model'
import type { Availability, ForumEvent, Format, GlobalBlock, Interval, PollWindow, Room, Slot } from '../core/model'
import { conferenceTimeZone, contains, formatDate, formatTime, formatUtcDateRange, parseUtcDateRange, parseUtcDateTime } from '../core/time'
import { AvailabilityHeatmap } from './AvailabilityHeatmap'
import { boundaryLabels, intervalBoundaries, intervalLabel } from './availabilityTime'
import { distinctDestination } from './Programme'
import type { ForumPanelProps } from './props'
import './organizer.css'

const formatNames: Record<Format, string> = {
  talk: 'Talk',
  panel: 'Panel',
  workshop: 'Workshop',
  poster: 'Poster',
}

const blockNames: Record<GlobalBlock['kind'], string> = {
  opening: 'Opening',
  plenary: 'Plenary',
  break: 'Break',
  closing: 'Conclusion',
}

type Dispatch = ForumPanelProps['dispatch']
type DraftItem = GlobalBlock | Slot
type ItemKind = GlobalBlock['kind'] | 'slot'
type SelectedTime = { windowId: string; start: string; end: string }

const quarterHour = 15 * 60_000

function orderedWindows(event: ForumEvent) {
  return [...event.windows].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
}

function windowLabel(window: PollWindow) {
  return window.dateOnly ? formatUtcDateRange(window) : intervalLabel(window, conferenceTimeZone)
}

function ProposedWindows({ event, dispatch }: { event: ForumEvent; dispatch: Dispatch }) {
  const [editing, setEditing] = useState<'dates' | 'times' | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const windows = orderedWindows(event)
  const dateOnly = editing === 'dates'

  async function addWindow(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault()
    if (pending) return
    const fields = new FormData(submission.currentTarget)
    const label = String(fields.get('label') ?? '').trim()
    if (dateOnly && !label) {
      setError('Enter a period name.')
      return
    }
    const first = String(fields.get('start') ?? '')
    const last = String(fields.get('end') ?? '')
    const start = dateOnly ? null : parseUtcDateTime(first)
    const end = dateOnly ? null : parseUtcDateTime(last)
    const range = dateOnly ? parseUtcDateRange(first, last) : start && end && { start, end }
    if (!range) {
      setError(dateOnly ? 'Choose a valid first and last date, in order.' : 'Enter a valid start and end in UTC.')
      return
    }
    if (Date.parse(range.start) >= Date.parse(range.end)) {
      setError('Choose an end time after the start.')
      return
    }
    setError('')
    setPending(true)
    try {
      const window: PollWindow = { id: crypto.randomUUID(), ...range, label: label || formatDate(range.start, conferenceTimeZone) }
      if (dateOnly) window.dateOnly = true
      if (await dispatch({ type: 'window', window })) setEditing(null)
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="organizer-section" aria-labelledby="proposed-windows-heading">
      <div className="organizer-section-heading">
        <h2 id="proposed-windows-heading">Proposed dates and times</h2>
        {!editing && <div className="organizer-actions">
          <button className="organizer-secondary" type="button" onClick={() => setEditing('dates')}>Propose a date period</button>
          <button className="organizer-secondary" type="button" onClick={() => setEditing('times')}>Propose a time window</button>
        </div>}
      </div>
      {windows.length > 0 && (
        <ul className="organizer-list">
          {windows.map((window) => <li key={window.id}><strong>{window.label}</strong><span>{windowLabel(window)} · UTC</span></li>)}
        </ul>
      )}
      {editing && (
        <form className="organizer-form" onSubmit={addWindow}>
          <label className="organizer-field">
            <span>{dateOnly ? 'Period name' : 'Window name (optional)'}</span>
            <input name="label" type="text" required={dateOnly} placeholder={dateOnly ? 'Mid-January' : undefined} />
          </label>
          <div className="organizer-form-grid">
            <label className="organizer-field">
              <span>{dateOnly ? 'First date (UTC)' : 'Start (UTC)'}</span>
              <input name="start" type={dateOnly ? 'date' : 'datetime-local'} step={dateOnly ? undefined : 900} required />
            </label>
            <label className="organizer-field">
              <span>{dateOnly ? 'Last date (inclusive, UTC)' : 'End (UTC)'}</span>
              <input name="end" type={dateOnly ? 'date' : 'datetime-local'} step={dateOnly ? undefined : 900} required />
            </label>
          </div>
          {error && <p className="organizer-error" role="alert">{error}</p>}
          <div className="organizer-actions">
            <button type="submit" className="organizer-primary" disabled={pending}>{dateOnly ? 'Add date period' : 'Add window'}</button>
            <button type="button" className="organizer-text-button" disabled={pending} onClick={() => { setEditing(null); setError('') }}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  )
}

function Rooms({ event, dispatch }: { event: ForumEvent; dispatch: Dispatch }) {
  const [editing, setEditing] = useState(false)
  const [kind, setKind] = useState<Room['kind']>('room')
  const [pending, setPending] = useState(false)
  const main = mainRoom(event)

  async function addRoom(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault()
    if (pending) return
    const fields = new FormData(submission.currentTarget)
    const room: Room = {
      id: crypto.randomUUID(),
      name: String(fields.get('name') ?? ''),
      formats: kind === 'poster-hall' ? ['poster'] : formats.filter((format) => fields.getAll('formats').includes(format)),
      kind,
      destination: '',
    }
    setPending(true)
    try {
      if (await dispatch({ type: 'room', room })) setEditing(false)
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="organizer-section" aria-labelledby="organizer-rooms-heading">
      <div className="organizer-section-heading">
        <h2 id="organizer-rooms-heading">Rooms</h2>
        {!editing && <button type="button" className="organizer-secondary" onClick={() => { setKind('room'); setEditing(true) }}>Add room</button>}
      </div>
      {event.rooms.length > 0 && (
        <ul className="organizer-list">
          {event.rooms.map((room) => <li key={room.id}><strong>{room.name}</strong><span>{room.kind === 'poster-hall' ? 'Poster hall' : `${room.id === main?.id ? 'Main room · ' : ''}${room.formats.map((format) => formatNames[format]).join(', ')}`}</span></li>)}
        </ul>
      )}
      {editing && (
        <form className="organizer-form" onSubmit={addRoom}>
          <div className="organizer-form-grid">
            <label className="organizer-field"><span>Room name</span><input name="name" type="text" required /></label>
            <label className="organizer-field">
              <span>Room type</span>
              <select value={kind} onChange={(change) => setKind(change.target.value as Room['kind'])}>
                <option value="room">Room</option>
                <option value="poster-hall">Poster hall</option>
              </select>
            </label>
          </div>
          {kind === 'room' && (
            <fieldset className="organizer-checkboxes">
              <legend>Formats</legend>
              {formats.filter((format) => format !== 'poster').map((format) => <label key={format}><input type="checkbox" name="formats" value={format} defaultChecked />{formatNames[format]}</label>)}
            </fieldset>
          )}
          <div className="organizer-actions">
            <button type="submit" className="organizer-primary" disabled={pending}>Save room</button>
            <button type="button" className="organizer-text-button" disabled={pending} onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  )
}

function utcInputTime(instant: string, offset = 0) {
  return new Date(Date.parse(instant) + offset).toISOString().slice(0, 16)
}

function DatePeriodTimes({ window, initial }: { window: PollWindow; initial?: Interval }) {
  const first = utcInputTime(window.start)
  const latestStart = utcInputTime(window.end, -quarterHour)
  const [start, setStart] = useState(initial ? utcInputTime(initial.start) : `${first.slice(0, 10)}T12:00`)
  const firstEnd = utcInputTime(window.start, quarterHour)
  const nextEnd = (value: string) => {
    const instant = parseUtcDateTime(value)
    return instant ? utcInputTime(instant, quarterHour) : firstEnd
  }
  const [end, setEnd] = useState(initial ? utcInputTime(initial.end) : nextEnd(start))

  return (
    <>
      <label className="organizer-field">
        <span>From (UTC)</span>
        <input name="start" type="datetime-local" step={900} min={first} max={latestStart} value={start} required
          onChange={event => {
            const value = event.currentTarget.value
            setStart(value)
            if (value && end <= value) setEnd(nextEnd(value))
          }} />
      </label>
      <label className="organizer-field">
        <span>Until (UTC)</span>
        <input name="end" type="datetime-local" step={900} min={nextEnd(start)} max={utcInputTime(window.end)} value={end}
          onChange={event => setEnd(event.currentTarget.value)} required />
      </label>
    </>
  )
}

function ProgrammeItemForm({ event, initialTime, item, busy, onSave, onCancel }: {
  event: ForumEvent
  initialTime?: SelectedTime
  item?: DraftItem
  busy: boolean
  onSave: (item: DraftItem) => void
  onCancel: () => void
}) {
  const windows = orderedWindows(event)
  const initialWindow = initialTime?.windowId ?? (item && windows.find((window) => contains(window, item))?.id)
  const [windowId, setWindowId] = useState(initialWindow ?? windows[0]?.id ?? '')
  const [kind, setKind] = useState<ItemKind>(item && 'kind' in item ? item.kind : 'slot')
  const [roomId, setRoomId] = useState(item && 'roomId' in item ? item.roomId : event.rooms[0]?.id ?? '')
  const [format, setFormat] = useState<Format | undefined>(item && 'format' in item ? item.format : undefined)
  const [startTime, setStartTime] = useState(item?.start ?? initialTime?.start ?? '')
  const [endTime, setEndTime] = useState(item?.end ?? initialTime?.end ?? '')
  const [title, setTitle] = useState(item && 'title' in item ? item.title : '')
  const [capacity, setCapacity] = useState(item && 'capacity' in item ? item.capacity : 6)
  const [error, setError] = useState('')
  const window = windows.find((window) => window.id === windowId)
  const { boundaries, labels } = useMemo(() => {
    const points = window && !window.dateOnly ? intervalBoundaries(window) : []
    return { boundaries: points, labels: boundaryLabels(points, conferenceTimeZone) }
  }, [window])
  if (!window) return <p className="scheduler-empty">Propose a time window to add programme items.</p>
  const startOptions = boundaries.slice(0, -1)
  const start = startOptions.find((instant) => Date.parse(instant) === Date.parse(startTime)) ?? startOptions[0]
  const endOptions = boundaries.filter((instant) => Date.parse(instant) > Date.parse(start))
  const end = endOptions.find((instant) => Date.parse(instant) === Date.parse(endTime)) ?? endOptions[0]
  const room = event.rooms.find((candidate) => candidate.id === roomId)
  const slotFormat = format && room?.formats.includes(format) ? format : room?.formats[0]
  const blockChoices = (Object.keys(blockNames) as GlobalBlock['kind'][]).filter((kind) => kind !== 'opening' || event.phase !== 'extension')

  function submit(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault()
    if (busy) return
    const fields = new FormData(submission.currentTarget)
    const selectedStart = window?.dateOnly ? parseUtcDateTime(String(fields.get('start'))) : start
    const selectedEnd = window?.dateOnly ? parseUtcDateTime(String(fields.get('end'))) : end
    if (!selectedStart || !selectedEnd || Date.parse(selectedStart) >= Date.parse(selectedEnd)) {
      setError('Choose an end time after the start.')
      return
    }
    const interval = { start: selectedStart, end: selectedEnd }
    const id = item?.id ?? crypto.randomUUID()
    if (kind === 'slot') {
      if (room && slotFormat) onSave({ id, roomId: room.id, format: slotFormat, capacity: slotFormat === 'poster' ? capacity : 1, ...interval })
    } else {
      onSave({ id, kind, title: title.trim() || blockNames[kind], ...interval })
    }
  }

  return (
    <form className="organizer-form" onSubmit={submit}>
      <div className="organizer-form-grid">
        <label className="organizer-field">
          <span>Programme item</span>
          <select value={kind} autoFocus={Boolean(initialTime)} onChange={(change) => { setKind(change.target.value as ItemKind); setTitle('') }}>
            <option value="slot">Room slot</option>
            {blockChoices.map((kind) => <option key={kind} value={kind}>{blockNames[kind]}</option>)}
          </select>
        </label>
        <label className="organizer-field">
          <span>Proposed dates or times</span>
          <select value={windowId} onChange={(change) => { setWindowId(change.target.value); setStartTime(''); setEndTime('') }}>
            {windows.map((window) => <option key={window.id} value={window.id}>{window.label} · {windowLabel(window)}</option>)}
          </select>
        </label>
        {window.dateOnly
          ? <DatePeriodTimes key={window.id} window={window} initial={startTime && endTime ? { start: startTime, end: endTime } : undefined} />
          : <>
              <label className="organizer-field">
                <span>From (UTC)</span>
                <select value={start} onChange={(change) => setStartTime(change.target.value)}>
                  {startOptions.map((instant, index) => <option key={instant} value={instant}>{labels[index]}</option>)}
                </select>
              </label>
              <label className="organizer-field">
                <span>Until (UTC)</span>
                <select value={end} onChange={(change) => setEndTime(change.target.value)}>
                  {endOptions.map((instant) => <option key={instant} value={instant}>{labels[boundaries.indexOf(instant)]}</option>)}
                </select>
              </label>
            </>}
      </div>
      {kind === 'slot' ? (
        <>
          <div className="organizer-form-grid">
            <label className="organizer-field">
              <span>Room</span>
              <select value={roomId} onChange={(change) => setRoomId(change.target.value)} required>
                {!event.rooms.length && <option value="">Add a programme room first</option>}
                {event.rooms.map((room) => <option key={room.id} value={room.id}>{room.name}</option>)}
              </select>
            </label>
            <label className="organizer-field">
              <span>Session format</span>
              <select value={slotFormat ?? ''} onChange={(change) => setFormat(change.target.value as Format)} required>
                {!room?.formats.length && <option value="">Select a room</option>}
                {room?.formats.map((format) => <option value={format} key={format}>{formatNames[format]}</option>)}
              </select>
            </label>
          </div>
          {slotFormat === 'poster' && <label className="organizer-field"><span>Poster capacity</span><input type="number" min={1} step={1} value={capacity} required onChange={(change) => setCapacity(change.target.valueAsNumber)} /></label>}
        </>
      ) : (
        <>
          <label className="organizer-field"><span>Title</span><input value={title} placeholder={blockNames[kind]} onChange={(change) => setTitle(change.target.value)} /></label>
          <p className="organizer-hint">{kind === 'break' ? 'All rooms closed' : mainRoom(event)?.name ?? 'Main stage'}</p>
        </>
      )}
      {error && <p className="organizer-error" role="alert">{error}</p>}
      <div className="organizer-actions">
        <button type="submit" className="organizer-primary" disabled={busy || (kind === 'slot' && !slotFormat)}>{item ? 'Save changes' : 'Add to draft'}</button>
        <button type="button" className="organizer-text-button" onClick={onCancel} disabled={busy}>Cancel</button>
      </div>
    </form>
  )
}

function DraftProgramme({ event, dispatch, selectedTime, clearSelected }: {
  event: ForumEvent
  dispatch: Dispatch
  selectedTime?: SelectedTime & { key: number }
  clearSelected: () => void
}) {
  const [form, setForm] = useState<DraftItem | 'new' | null>(null)
  const [pending, setPending] = useState(false)
  const extension = event.phase === 'extension'
  const items = [...event.draft.slots, ...event.draft.blocks].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
  const editing = form !== null || selectedTime !== undefined
  const currentItem = selectedTime || form === 'new' || form === null ? undefined : form
  const publishedClosing = event.published.blocks.find((block) => block.kind === 'closing')

  async function changeDraft(item: DraftItem, remove = false) {
    if (pending) return
    const slots = event.draft.slots.filter((slot) => slot.id !== item.id)
    const blocks = event.draft.blocks.filter((block) => block.id !== item.id)
    if (!remove) {
      if ('roomId' in item) slots.push(item)
      else blocks.push(item)
    }
    setPending(true)
    try {
      if (await dispatch({ type: 'draft', round: { slots, blocks } })) {
        setForm(null)
        clearSelected()
      }
    } finally {
      setPending(false)
    }
  }

  async function finishRound(type: 'publish' | 'end-empty-extension') {
    setPending(true)
    try {
      await dispatch({ type })
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="organizer-section" aria-labelledby="draft-programme-heading">
      <div className="organizer-section-heading">
        <div>
          <h2 id="draft-programme-heading">{extension ? 'Capacity round' : 'Draft programme'}</h2>
          {!extension && !items.length && <p>Requires an opening, a slot and a conclusion.</p>}
        </div>
        {!editing && <button type="button" className="organizer-secondary" disabled={!event.windows.length} onClick={() => setForm('new')}>Add programme item</button>}
      </div>
      {items.length > 0 && (
        <ul className="organizer-list organizer-draft-list">
          {items.map((item) => (
            <li key={item.id}>
              <div>
                <strong>{'title' in item ? item.title : `${formatNames[item.format]} · ${event.rooms.find((room) => room.id === item.roomId)?.name ?? ''}`}</strong>
                <span>{intervalLabel(item, conferenceTimeZone)}{'format' in item && item.format === 'poster' ? ` · ${item.capacity} posters` : ''}</span>
              </div>
              <div className="organizer-actions">
                <button className="organizer-text-button" type="button" disabled={pending} aria-label={`Edit ${'title' in item ? item.title : `${formatNames[item.format]} slot`} at ${formatTime(item.start, conferenceTimeZone)}`} onClick={() => { clearSelected(); setForm(item) }}>Edit</button>
                <button className="organizer-text-button" type="button" disabled={pending} aria-label={`Remove ${'title' in item ? item.title : `${formatNames[item.format]} slot`} at ${formatTime(item.start, conferenceTimeZone)}`} onClick={() => void changeDraft(item, true)}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {extension && publishedClosing && <p className="organizer-hint">Current conclusion · {intervalLabel(publishedClosing, conferenceTimeZone)}. Extending the programme moves the conclusion to the end.</p>}
      {editing && (
        <ProgrammeItemForm key={selectedTime ? `time-${selectedTime.key}` : currentItem?.id ?? 'new'} event={event} initialTime={selectedTime} item={currentItem} busy={pending}
          onSave={(item) => void changeDraft(item)} onCancel={() => { setForm(null); clearSelected() }} />
      )}
      <div className="organizer-actions">
        {extension && !items.length
          ? <button type="button" className="organizer-secondary" disabled={pending || editing} onClick={() => void finishRound('end-empty-extension')}>End empty round</button>
          : <button type="button" className="organizer-primary" disabled={pending || editing || !items.length} onClick={() => void finishRound('publish')}>{extension ? 'Publish capacity round' : 'Publish slots and open booking'}</button>}
      </div>
    </section>
  )
}

function SaveVenueField({ label, value, kind, save }: {
  label: string
  value: string
  kind: 'text' | 'url'
  save: (value: string) => Promise<boolean>
}) {
  const [input, setInput] = useState(value)
  const [pending, setPending] = useState(false)

  async function submit(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault()
    if (pending) return
    setPending(true)
    try {
      if (await save(input)) setInput(input.trim())
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit} className="organizer-venue-row">
      <label className="organizer-field">
        <span>{label}</span>
        <input type={kind} value={input} required placeholder={kind === 'url' ? 'https://…' : 'Name in the venue'} onChange={(change) => setInput(change.target.value)} />
      </label>
      <button type="submit" className="organizer-secondary" disabled={pending || input.trim() === value} aria-label={`Save ${label}`}>Save</button>
    </form>
  )
}

function Venue({ event, dispatch }: { event: ForumEvent; dispatch: Dispatch }) {
  const [pending, setPending] = useState(false)
  const live = event.phase === 'live'
  const requiredRooms = roomsRequiringDestinations(event)
  const rooms = event.rooms.filter((room) => requiredRooms.has(room.id))
  const ready = rooms.length === requiredRooms.size && rooms.every((room) => room.destination.trim()) && event.meetingUrl

  async function openConference() {
    setPending(true)
    try {
      await dispatch({ type: 'freeze' })
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="organizer-section" aria-labelledby="venue-heading">
      <h2 id="venue-heading">Venue</h2>
      {live ? (
        <ul className="organizer-list">
          {rooms.map((room) => {
            const destination = distinctDestination(room)
            return <li key={room.id}><strong>{room.name}</strong>{destination && <span>{destination}</span>}</li>
          })}
        </ul>
      ) : (
        <>
          <div className="organizer-venue-rows">
            {rooms.map((room) => <SaveVenueField key={room.id} label={room.name} kind="text" value={room.destination} save={(destination) => dispatch({ type: 'map-room', roomId: room.id, destination })} />)}
            <SaveVenueField label="Shared meeting link" kind="url" value={event.meetingUrl} save={(url) => dispatch({ type: 'meeting', url })} />
          </div>
          <div className="organizer-freeze">
            <p>{ready ? 'Opening freezes the programme and publishes the meeting link.' : 'Save the venue room names and meeting link to open the conference.'}</p>
            <button type="button" className="organizer-primary" disabled={pending || !ready} onClick={() => void openConference()}>Open conference</button>
          </div>
        </>
      )}
    </section>
  )
}

export function Organizer({ event, profiles, actor, dispatch, availability }: Omit<ForumPanelProps, 'zone'> & { availability: Availability[] }) {
  const [phasePending, setPhasePending] = useState(false)
  const [selectedTime, setSelectedTime] = useState<(SelectedTime & { key: number }) | undefined>()
  const canOrganize = Boolean(actor && event.organizerIds.includes(actor.id))
  const editingProgramme = event.phase === 'planning' || event.phase === 'extension'
  const booked = new Set(event.bookings.map((booking) => booking.sessionId))
  const awaitingSlot = event.sessions.filter((session) => !booked.has(session.id))
  const organizerNames = profiles.filter((profile) => event.organizerIds.includes(profile.id)).map((profile) => profile.name)

  async function advance(type: 'begin-planning' | 'begin-extension') {
    setPhasePending(true)
    try {
      await dispatch({ type })
    } finally {
      setPhasePending(false)
    }
  }

  return (
    <section className="scheduler-panel" aria-label="Organizer">
      {!canOrganize ? (
        <p className="scheduler-empty">{organizerNames.length ? `Switch to ${new Intl.ListFormat('en', { type: 'disjunction' }).format(organizerNames)} to manage this event.` : 'An organizer profile can manage this event.'}</p>
      ) : (
        <>
          {(event.phase === 'booking' || event.phase === 'extension') && (
            <section className="organizer-section" aria-labelledby="awaiting-slot-heading">
              <div className="organizer-section-heading">
                <h2 id="awaiting-slot-heading">Awaiting slots ({awaitingSlot.length})</h2>
                {event.phase === 'booking' && <button className="organizer-secondary" type="button" disabled={phasePending} onClick={() => void advance('begin-extension')}>Start next capacity round</button>}
              </div>
              {awaitingSlot.length > 0 && (
                <ul className="organizer-list">{awaitingSlot.map((session) => <li key={session.id}><strong>{session.title}</strong><span>{formatNames[session.format]}</span></li>)}</ul>
              )}
            </section>
          )}
          {(event.phase === 'gathering' || editingProgramme) && <ProposedWindows event={event} dispatch={dispatch} />}
          {event.phase !== 'live' && event.windows.length > 0 && (
            <section className="organizer-section" aria-labelledby="heatmap-heading">
              <h2 id="heatmap-heading">Availability heatmap</h2>
              <AvailabilityHeatmap key={event.id} event={event} zone={conferenceTimeZone} availability={availability}
                onSelect={editingProgramme ? time => setSelectedTime(previous => ({ ...time, key: (previous?.key ?? 0) + 1 })) : undefined} />
            </section>
          )}
          {event.phase === 'gathering' && (
            <div className="organizer-actions">
              <button className="organizer-primary" type="button" disabled={phasePending || !event.windows.length} onClick={() => void advance('begin-planning')}>Start planning</button>
            </div>
          )}
          {editingProgramme && (
            <>
              <Rooms event={event} dispatch={dispatch} />
              <DraftProgramme event={event} dispatch={dispatch} selectedTime={selectedTime} clearSelected={() => setSelectedTime(undefined)} />
            </>
          )}
          {(event.phase === 'booking' || event.phase === 'live') && <Venue event={event} dispatch={dispatch} />}
        </>
      )}
    </section>
  )
}
