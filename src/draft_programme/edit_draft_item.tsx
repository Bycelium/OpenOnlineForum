import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { formats } from '../open_forum/model'
import type { ForumEvent, Room } from '../view_programme/model'
import type { Format } from '../open_forum/model'
import { parseUtcDateTime } from '../time'
import { categoryName } from '../shared/category_label'
import { draftBlockKinds, draftItemAt, draftProblem, isSlotKind, isoDay } from './find_draft_item'
import type { DraftItem, DraftItemKind } from './find_draft_item'
import './edit_draft_item.css'

function clockField(time: number) {
  return new Date(time).toISOString().slice(11, 16)
}

function endLabel(start: number, end: number) {
  return isoDay(start) === isoDay(end) ? clockField(end) : `${isoDay(end)}, ${clockField(end)}`
}

export function DraftItemEditor({ event, item, removable, fixedKind, busy, onSave, onRemove, onCancel, onAddRoom, onSplit, onSplitInNewRoom }: {
  event: ForumEvent
  item: DraftItem
  removable: boolean
  fixedKind: boolean
  busy: boolean
  onSave: (item: DraftItem) => void
  onRemove: () => void
  onCancel: () => void
  onAddRoom: (format: Format, anchor: HTMLElement) => void
  onSplit: (room: Room) => void
  onSplitInNewRoom: (format: Format, anchor: HTMLElement) => void
}) {
  const initialKind = 'kind' in item ? item.kind : item.format
  const originalStart = Date.parse(item.start)
  const originalEnd = Date.parse(item.end)
  const [kind, setKind] = useState(initialKind)
  const typeMenu = useRef<HTMLDetailsElement>(null)
  const changeTypeButton = useRef<HTMLElement>(null)
  const [title, setTitle] = useState('title' in item ? item.title : '')
  const [day, setDay] = useState(() => isoDay(originalStart))
  const [startTime, setStartTime] = useState(() => clockField(originalStart))
  const [minutes, setMinutes] = useState(String((originalEnd - originalStart) / 60_000))
  const [roomChoice, setRoomChoice] = useState('roomId' in item ? item.roomId : '')
  const [capacity, setCapacity] = useState('format' in item && item.format === 'poster' ? String(item.capacity) : '6')
  const [error, setError] = useState('')
  const format = isSlotKind(kind) ? kind : undefined
  const rooms = format ? event.rooms.filter(room => room.formats.includes(format)) : []
  const room = rooms.find(room => room.id === roomChoice) ?? rooms[0]
  const start = Date.parse(parseUtcDateTime(`${day}T${startTime}`) ?? '')
  const end = start + Number(minutes) * 60_000
  const hasTime = Number.isFinite(start) && Number.isFinite(end) && end > start && end <= 8.64e15
  const splitItem = 'format' in item ? draftItemAt(event, item.format, originalStart, originalEnd) : undefined
  const parallelRooms = splitItem && 'format' in item ? event.rooms.filter(nextRoom => nextRoom.id !== item.roomId &&
    nextRoom.formats.includes(item.format) && !draftProblem(event, { ...item, id: splitItem.id, roomId: nextRoom.id })) : []

  function changeKind(nextKind: DraftItemKind) {
    if (title === categoryName(kind)) setTitle('')
    setKind(nextKind)
    setError('')
    if (typeMenu.current) typeMenu.current.open = false
    changeTypeButton.current?.focus()
  }

  function submit(submission: FormEvent<HTMLFormElement>) {
    submission.preventDefault()
    if (busy) return
    if (!hasTime) {
      setError('Choose a valid date, start time and duration.')
      return
    }
    const candidate = { ...draftItemAt(event, kind, start, end, room?.id), id: item.id,
      ...(start === originalStart ? { start: item.start } : undefined),
      ...(end === originalEnd ? { end: item.end } : undefined) }
    if ('title' in candidate) candidate.title = title.trim() || categoryName(kind)
    if ('format' in candidate && candidate.format === 'poster') candidate.capacity = Number(capacity)
    onSave(candidate)
  }

  return (
    <div className="draft-item-editor">
      <form className="draft-item-form" onSubmit={submit} onChange={() => setError('')}>
        <fieldset className="draft-item-fields" disabled={busy}>
          {!fixedKind && <details ref={typeMenu} className="draft-type-disclosure">
            <summary ref={changeTypeButton} data-organizer-focus>
              <span data-category={kind}>{categoryName(kind)}</span>
              <span>Change type</span>
            </summary>
            <div className="draft-creation-options">
              {([['Room slots', formats], ['All rooms', draftBlockKinds(event, item)]] as const).map(([label, candidates]) =>
                candidates.length > 0 && <div className="draft-creation-group" key={label} role="group" aria-label={label}>
                  <span>{label}</span>
                  {candidates.map(candidate => <button type="button" key={candidate} data-category={candidate}
                    aria-pressed={candidate === kind} onClick={() => changeKind(candidate)}>{categoryName(candidate)}</button>)}
                </div>
              )}
            </div>
          </details>}
          {format && rooms.length === 1 ? (
            <div className="organizer-field draft-item-room-name">Room <span>{room?.name}</span></div>
          ) : format ? (
            <fieldset className="organizer-checkboxes draft-item-rooms">
              <legend>Room</legend>
              {rooms.map(candidate => <label key={candidate.id}>
                <input type="radio" name="draftRoom" value={candidate.id} checked={candidate.id === room?.id} onChange={() => setRoomChoice(candidate.id)} />{candidate.name}
              </label>)}
              {rooms.length === 0 && <button type="button" className="organizer-text-button" aria-haspopup="dialog"
                onClick={event => onAddRoom(format, event.currentTarget)}>{format === 'poster' ? 'Add poster hall' : 'Add compatible room'}</button>}
            </fieldset>
          ) : (
            <label className="organizer-field">
              <span>Title</span>
              <input data-organizer-focus value={title} placeholder={categoryName(kind)} onChange={change => setTitle(change.currentTarget.value)} />
            </label>
          )}
          <div className="draft-item-time-fields">
            <label className="organizer-field">
              <span>Date (UTC)</span>
              <input type="date" value={day} required onChange={change => setDay(change.currentTarget.value)} />
            </label>
            <label className="organizer-field">
              <span>Start</span>
              <input type="time" value={startTime} required step={900} onChange={change => setStartTime(change.currentTarget.value)} />
            </label>
            <label className="organizer-field">
              <span>Minutes</span>
              <input type="number" value={minutes} required min={15} step={15} onChange={change => setMinutes(change.currentTarget.value)} />
            </label>
          </div>
          <div className="draft-item-detail-row">
            {hasTime && <output className="organizer-hint">Ends {endLabel(start, end)} UTC</output>}
            {format === 'poster' && <label className="organizer-field draft-item-capacity">
              <span>Poster places</span>
              <input type="number" value={capacity} min={1} max={Number.MAX_SAFE_INTEGER} step={1} required onChange={change => setCapacity(change.currentTarget.value)} />
            </label>}
          </div>
        </fieldset>
        {error && <p className="organizer-error" role="alert">{error}</p>}
        <div className="organizer-actions">
          <button type="submit" className="organizer-primary" disabled={busy || Boolean(format && !room)}>Save changes</button>
          <button type="button" className="organizer-text-button" onClick={onCancel} disabled={busy}>Cancel</button>
          {removable && <button type="button" className="organizer-text-button draft-item-remove" disabled={busy} onClick={onRemove}>Remove</button>}
        </div>
      </form>
      {'format' in item && <details className="draft-item-split">
        <summary>Split into parallel sessions</summary>
        <p className="organizer-hint">Add a slot with the same time and format in another room.</p>
        <div className="organizer-actions">
          {parallelRooms.map(candidate => <button type="button" className="organizer-secondary" disabled={busy} key={candidate.id}
            onClick={() => onSplit(candidate)}>Add in {candidate.name}</button>)}
          <button type="button" className="organizer-text-button" disabled={busy} onClick={event => onSplitInNewRoom(item.format, event.currentTarget)}>
            {item.format === 'poster' ? 'New poster hall' : 'New room'}
          </button>
        </div>
      </details>}
    </div>
  )
}
