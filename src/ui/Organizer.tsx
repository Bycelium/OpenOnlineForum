import { useState } from 'react'
import type { FormEvent } from 'react'
import { availabilityForInterval, mainRoom, roomsRequiringDestinations } from '../core/actions'
import { formats } from '../core/model'
import type { ForumEvent, Format, GlobalBlock, Phase, Room, Slot } from '../core/model'
import { contains, formatDate, formatTime, resolveWallTime } from '../core/time'
import { boundaryLabels, intervalBoundaries, intervalLabel } from './Availability'
import type { ForumPanelProps } from './props'
import './organizer.css'

const phaseNames: Record<Phase, string> = {
  gathering: 'Gathering',
  planning: 'Planning',
  booking: 'Booking',
  extension: 'Extension',
  live: 'Live',
}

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

function orderedWindows(event: ForumEvent) {
  return [...event.windows].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
}

function DateTimeField({ label, zone, name }: { label: string; zone: string; name: string }) {
  const [local, setLocal] = useState('')
  const instants = resolveWallTime(local, zone)
  const labels = boundaryLabels(instants, zone)

  return (
    <div className="organizer-time-field">
      <label className="organizer-field">
        <span>{label}</span>
        <input name={`${name}-local`} type="datetime-local" step={900} value={local} required onChange={(event) => setLocal(event.target.value)} />
      </label>
      {instants.length > 1 ? (
        <label className="organizer-field">
          <span>{label} during the clock change</span>
          <select name={name}>
            {instants.map((instant, index) => <option value={instant} key={instant}>{labels[index]}</option>)}
          </select>
        </label>
      ) : <input type="hidden" name={name} value={instants[0] ?? ''} />}
    </div>
  )
}

function ProposedWindows({ event, dispatch }: { event: ForumEvent; dispatch: Dispatch }) {
  const [editing, setEditing] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const windows = orderedWindows(event)

  async function addWindow(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault()
    if (pending) return
    const fields = new FormData(submission.currentTarget)
    const start = String(fields.get('start') ?? '')
    const end = String(fields.get('end') ?? '')
    if (!start || !end) {
      setError('A time falls in a clock change. Choose an available local time.')
      return
    }
    if (Date.parse(start) >= Date.parse(end)) {
      setError('Choose an end time after the start.')
      return
    }
    setError('')
    setPending(true)
    try {
      const label = String(fields.get('label') ?? '').trim() || formatDate(start, event.timezone)
      if (await dispatch({ type: 'window', window: { id: crypto.randomUUID(), start, end, label } })) setEditing(false)
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="organizer-section" aria-labelledby="proposed-windows-heading">
      <div className="organizer-section-heading">
        <div>
          <h3 id="proposed-windows-heading">Proposed windows</h3>
          <p>Participants can share when they’re free within each window.</p>
        </div>
        {!editing && <button className="organizer-secondary" type="button" onClick={() => setEditing(true)}>+ Propose a window</button>}
      </div>
      {windows.length > 0 ? (
        <ul className="organizer-list">
          {windows.map((window) => <li key={window.id}><strong>{window.label}</strong><span>{intervalLabel(window, event.timezone)}</span></li>)}
        </ul>
      ) : !editing && <p className="scheduler-empty">Add the first window to start collecting availability.</p>}
      {editing && (
        <form className="organizer-form" onSubmit={addWindow}>
          <label className="organizer-field">
            <span>Window name <span className="organizer-optional">Optional</span></span>
            <input name="label" type="text" placeholder="Saturday afternoon" />
          </label>
          <div className="organizer-form-grid">
            <DateTimeField label="Start" name="start" zone={event.timezone} />
            <DateTimeField label="End" name="end" zone={event.timezone} />
          </div>
          {error && <p className="organizer-error" role="alert">{error}</p>}
          <div className="organizer-actions">
            <button type="submit" className="organizer-primary" disabled={pending}>Add window</button>
            <button type="button" className="organizer-text-button" disabled={pending} onClick={() => { setEditing(false); setError('') }}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  )
}

function AvailabilityHeatmap({ event, participantIds, onSelect }: {
  event: ForumEvent
  participantIds: string[]
  onSelect?: (time: SelectedTime) => void
}) {
  const windows = orderedWindows(event)
  const [windowId, setWindowId] = useState('')
  const [selectedStart, setSelectedStart] = useState('')
  const window = windows.find((item) => item.id === windowId) ?? windows[0]
  if (!window) return null
  const boundaries = intervalBoundaries(window)
  const labels = boundaryLabels(boundaries, event.timezone)
  const cells = boundaries.slice(0, -1).map((start, index) => {
    const end = boundaries[index + 1]
    return { start, end, label: labels[index], counts: availabilityForInterval(event, { start, end }, participantIds) }
  })
  const active = cells.find((cell) => cell.start === selectedStart)
  const respondents = new Set(event.availability.filter((vote) => vote.windowId === window.id).map((vote) => vote.personId)).size

  return (
    <section className="organizer-section" aria-labelledby="heatmap-heading">
      <div className="organizer-section-heading">
        <div>
          <h3 id="heatmap-heading">Availability heatmap</h3>
          <p>Each square shows how many people can attend for that quarter hour.</p>
        </div>
        <label className="organizer-field organizer-heatmap-select">
          <span className="scheduler-visually-hidden">Window to inspect</span>
          <select value={window.id} onChange={(change) => { setWindowId(change.target.value); setSelectedStart('') }}>
            {windows.map((item) => <option key={item.id} value={item.id}>{item.label} · {formatDate(item.start, event.timezone)}</option>)}
          </select>
        </label>
      </div>
      <div className="organizer-heatmap-meta">
        <span>{intervalLabel(window, event.timezone)}</span>
        <span>{respondents} / {participantIds.length} responded</span>
      </div>
      <div className="organizer-heatmap" aria-label={`Availability during ${window.label}`}>
        {cells.map(({ start, end, label, counts }) => {
          const intensity = counts.full === 0 ? 0 : Math.ceil(counts.full / Math.max(1, participantIds.length) * 4)
          const description = `${intervalLabel({ start, end }, event.timezone)}. ${counts.full} available, ${counts.unavailable} unavailable, ${counts.unknown} unanswered.`
          return (
            <div key={start} className="organizer-heatmap-unit">
              <button type="button" className={`organizer-heatmap-cell intensity-${intensity}`} title={description} aria-label={description} aria-pressed={start === selectedStart} onClick={() => setSelectedStart(start)}>{counts.full}</button>
              <span aria-hidden="true" className="organizer-heatmap-time">{label}</span>
            </div>
          )
        })}
      </div>
      {active && (
        <div className="organizer-heatmap-detail">
          <div role="status"><strong>{intervalLabel(active, event.timezone)}</strong> · {active.counts.full} available · {active.counts.unavailable} unavailable · {active.counts.unknown} unanswered</div>
          {onSelect && <button type="button" className="organizer-text-button" onClick={() => onSelect({ windowId: window.id, start: active.start, end: active.end })}>Use this time</button>}
        </div>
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
        <div>
          <h3 id="organizer-rooms-heading">Programme rooms</h3>
          <p>Use rooms for talks, panels and workshops. A poster hall can host several posters in one slot.</p>
        </div>
        {!editing && <button type="button" className="organizer-secondary" onClick={() => { setKind('room'); setEditing(true) }}>+ Add room</button>}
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
  const window = windows.find((window) => window.id === windowId)
  if (!window) return <p className="scheduler-empty">Propose a time window to add programme items.</p>
  const boundaries = intervalBoundaries(window)
  const labels = boundaryLabels(boundaries, event.timezone)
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
    const id = item?.id ?? crypto.randomUUID()
    if (kind === 'slot') {
      if (room && slotFormat) onSave({ id, roomId: room.id, format: slotFormat, capacity: slotFormat === 'poster' ? capacity : 1, start, end })
    } else {
      onSave({ id, kind, title: title.trim() || blockNames[kind], start, end })
    }
  }

  return (
    <form className="organizer-form" onSubmit={submit}>
      <div className="organizer-form-grid">
        <label className="organizer-field">
          <span>Programme item</span>
          <select value={kind} onChange={(change) => { setKind(change.target.value as ItemKind); setTitle('') }}>
            <option value="slot">Room slot</option>
            {blockChoices.map((kind) => <option key={kind} value={kind}>{blockNames[kind]}</option>)}
          </select>
        </label>
        <label className="organizer-field">
          <span>Proposed window</span>
          <select value={windowId} onChange={(change) => { setWindowId(change.target.value); setStartTime(''); setEndTime('') }}>
            {windows.map((window) => <option key={window.id} value={window.id}>{window.label} · {intervalLabel(window, event.timezone)}</option>)}
          </select>
        </label>
        <label className="organizer-field">
          <span>From</span>
          <select value={start} onChange={(change) => setStartTime(change.target.value)}>
            {startOptions.map((instant, index) => <option key={instant} value={instant}>{labels[index]}</option>)}
          </select>
        </label>
        <label className="organizer-field">
          <span>Until</span>
          <select value={end} onChange={(change) => setEndTime(change.target.value)}>
            {endOptions.map((instant) => <option key={instant} value={instant}>{labels[boundaries.indexOf(instant)]}</option>)}
          </select>
        </label>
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
          <p className="organizer-hint">{kind === 'break' ? 'All rooms close during the break.' : `Everyone meets in ${mainRoom(event)?.name ?? 'Main stage'}.`}</p>
        </>
      )}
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
  const currentItem = form === 'new' || form === null ? undefined : form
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
          <h3 id="draft-programme-heading">{extension ? 'Next capacity round' : 'Draft programme'}</h3>
          <p>{extension ? 'Publish the round to make its new slots available together.' : 'Add an opening, room slots and a conclusion. Add plenaries and breaks where needed.'}</p>
        </div>
        {!editing && <button type="button" className="organizer-secondary" disabled={!event.windows.length} onClick={() => setForm('new')}>+ Add programme item</button>}
      </div>
      {items.length > 0 && (
        <ul className="organizer-list organizer-draft-list">
          {items.map((item) => (
            <li key={item.id}>
              <div>
                <strong>{'title' in item ? item.title : `${formatNames[item.format]} · ${event.rooms.find((room) => room.id === item.roomId)?.name ?? ''}`}</strong>
                <span>{intervalLabel(item, event.timezone)}{'format' in item && item.format === 'poster' ? ` · ${item.capacity} posters` : ''}</span>
              </div>
              <div className="organizer-actions">
                <button className="organizer-text-button" type="button" disabled={pending} aria-label={`Edit ${'title' in item ? item.title : `${formatNames[item.format]} slot`} at ${formatTime(item.start, event.timezone)}`} onClick={() => { clearSelected(); setForm(item) }}>Edit</button>
                <button className="organizer-text-button" type="button" disabled={pending} aria-label={`Remove ${'title' in item ? item.title : `${formatNames[item.format]} slot`} at ${formatTime(item.start, event.timezone)}`} onClick={() => void changeDraft(item, true)}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {extension && publishedClosing && <p className="organizer-hint">Current conclusion · {intervalLabel(publishedClosing, event.timezone)}. Adding capacity beyond it moves the conclusion to the end of the programme.</p>}
      {editing && (
        <ProgrammeItemForm key={selectedTime ? `time-${selectedTime.key}` : currentItem?.id ?? 'new'} event={event} initialTime={selectedTime} item={currentItem} busy={pending}
          onSave={(item) => void changeDraft(item)} onCancel={() => { setForm(null); clearSelected() }} />
      )}
      <div className="organizer-actions organizer-section-footer">
        <button type="button" className="organizer-primary" disabled={pending || editing || !items.length} onClick={() => void finishRound('publish')}>{extension ? 'Publish capacity round' : 'Publish slots and open booking'}</button>
        {extension && !items.length && <button type="button" className="organizer-secondary" disabled={pending || editing} onClick={() => void finishRound('end-empty-extension')}>End empty round</button>}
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
  const ready = [...requiredRooms].every((id) => event.rooms.find((room) => room.id === id)?.destination.trim()) && event.meetingUrl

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
      <div className="organizer-section-heading">
        <div>
          <h3 id="venue-heading">Conference venue</h3>
          <p>{live ? 'The shared link and venue room names are visible on the live programme.' : 'Match the programme’s rooms to names in the venue and save the shared meeting link.'}</p>
        </div>
      </div>
      {live ? (
        <ul className="organizer-list">
          {event.rooms.map((room) => <li key={room.id}><strong>{room.name}</strong><span>{room.destination}</span></li>)}
          <li><strong>Shared meeting link</strong><a href={event.meetingUrl} target="_blank" rel="noreferrer">Join conference ↗</a></li>
        </ul>
      ) : (
        <>
          <div className="organizer-venue-rows">
            {event.rooms.map((room) => <SaveVenueField key={room.id} label={room.name} kind="text" value={room.destination} save={(destination) => dispatch({ type: 'map-room', roomId: room.id, destination })} />)}
            <SaveVenueField label="Shared meeting link" kind="url" value={event.meetingUrl} save={(url) => dispatch({ type: 'meeting', url })} />
          </div>
          {event.phase === 'booking' && (
            <div className="organizer-section-footer organizer-freeze">
              <div><strong>Ready to open?</strong><p>Opening the conference freezes the programme and shares the meeting link.</p></div>
              <button type="button" className="organizer-primary" disabled={pending || !ready} onClick={() => void openConference()}>Open conference</button>
            </div>
          )}
        </>
      )}
    </section>
  )
}

export function Organizer({ event, profiles, actor, dispatch }: ForumPanelProps) {
  const [phasePending, setPhasePending] = useState(false)
  const [selectedTime, setSelectedTime] = useState<(SelectedTime & { key: number }) | undefined>()
  const canOrganize = Boolean(actor && event.organizerIds.includes(actor.id))
  const phases = Object.keys(phaseNames) as Phase[]
  const editingProgramme = event.phase === 'planning' || event.phase === 'extension'
  const hasProgramme = ['booking', 'extension', 'live'].includes(event.phase)
  const participantIds = [...new Set([...profiles.map((profile) => profile.id), ...event.availability.map((vote) => vote.personId)])]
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
    <section className="scheduler-panel organizer-panel" aria-labelledby="organizer-heading">
      <header className="scheduler-heading">
        <h2 id="organizer-heading">Organizer desk</h2>
        <p>Event time zone <span className="scheduler-timezone">{event.timezone}</span></p>
      </header>
      <ol className="organizer-phases" aria-label="Event phases">
        {phases.map((phase) => <li key={phase} aria-current={phase === event.phase ? 'step' : undefined}>{phaseNames[phase]}</li>)}
      </ol>
      {!canOrganize ? (
        <p className="scheduler-empty">{organizerNames.length ? `Switch to ${new Intl.ListFormat('en', { type: 'disjunction' }).format(organizerNames)} to manage this event.` : 'An organizer profile can manage this event.'}</p>
      ) : <>
      {event.phase === 'gathering' && (
        <div className="organizer-phase-action">
          <p>Propose dates and check when participants can join.</p>
          <button className="organizer-primary" type="button" disabled={phasePending || !event.windows.length} onClick={() => void advance('begin-planning')}>Start planning</button>
        </div>
      )}
      {hasProgramme && (
        <div className="organizer-phase-action">
          <p>{event.phase === 'live' ? 'The programme is frozen.' : `${event.bookings.length} sessions booked across ${event.published.slots.length} published slots. Booking stays open during capacity rounds.`}</p>
          {event.phase === 'booking' && <button className="organizer-secondary" type="button" disabled={phasePending} onClick={() => void advance('begin-extension')}>Start next capacity round</button>}
        </div>
      )}
      {(event.phase === 'booking' || event.phase === 'extension') && (
        <section className="organizer-section" aria-labelledby="awaiting-slot-heading">
          <div className="organizer-section-heading">
            <div><h3 id="awaiting-slot-heading">Awaiting slots ({awaitingSlot.length})</h3></div>
          </div>
          {awaitingSlot.length ? (
            <ul className="organizer-list">{awaitingSlot.map((session) => <li key={session.id}><strong>{session.title}</strong><span>{formatNames[session.format]}</span></li>)}</ul>
          ) : <p className="scheduler-empty">Every submitted session has a slot.</p>}
        </section>
      )}
      {(event.phase === 'gathering' || editingProgramme) && <ProposedWindows event={event} dispatch={dispatch} />}
      {event.phase !== 'live' && <AvailabilityHeatmap event={event} participantIds={participantIds} onSelect={editingProgramme ? (time) => setSelectedTime((previous) => ({ ...time, key: (previous?.key ?? 0) + 1 })) : undefined} />}
      {editingProgramme && (
        <>
          <Rooms event={event} dispatch={dispatch} />
          <DraftProgramme event={event} dispatch={dispatch} selectedTime={selectedTime} clearSelected={() => setSelectedTime(undefined)} />
        </>
      )}
      {hasProgramme && <Venue event={event} dispatch={dispatch} />}
      </>}
    </section>
  )
}
