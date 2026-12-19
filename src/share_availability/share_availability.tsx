import { useId, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { availabilityStatusAt, indexCalendar } from './calendar'
import type { Availability as PersonAvailability, AvailabilityChange, AvailabilityCommand, AvailabilityStatus } from './model'
import type { Interval } from '../time'
import type { Profile } from '../open_forum/model'
import { AvailabilityEditor } from './edit_availability'
import { AvailabilityMonthCalendar, availabilitySelectionLabel } from './browse_availability_month'
import type { AvailabilitySelection } from './browse_availability_month'
import { indexAvailability } from './measure_availability'
import { Icon } from '../shared/icon'

function selectionResponse(ranges: Interval[], calendar: ReturnType<typeof indexCalendar>) {
  let response: 'maybe' | 'unavailable' | undefined
  for (const range of ranges) {
    const status = availabilityStatusAt(calendar, range)
    if (status === 'available') continue
    if (status === 'unknown' || (response && response !== status)) return undefined
    response = status
  }
  return response
}

function AvailabilityUndo({ undo, canUndo, busy }: { undo: () => void; canUndo: boolean; busy: boolean }) {
  return <button type="button" className="availability-editor-action" aria-disabled={!canUndo || busy} data-available={canUndo}
    onClick={() => { if (canUndo && !busy) undo() }}><span aria-hidden="true">↶</span> Undo</button>
}

function AvailabilityAnswer({ selection, summary, index, calendar, zone, commit, undo, canUndo, busy, compact }: {
  selection: AvailabilitySelection
  summary: ReactNode
  index: ReturnType<typeof indexAvailability>
  calendar: ReturnType<typeof indexCalendar>
  zone: string
  commit: (ranges: Interval[], status: AvailabilityStatus, preserveAvailable?: true) => void
  undo: () => void
  canUndo: boolean
  busy: boolean
  compact: boolean
}) {
  const [showTimes, setShowTimes] = useState(false)
  const labelId = useId()
  const hoursId = useId()
  const ranges = useMemo(() => selection.days.flatMap(day => day.slots.map(({ start, end }) => ({ start, end }))), [selection.days])
  const response = useMemo(() => selectionResponse(ranges, calendar), [ranges, calendar])
  const enabled = ranges.length > 0 && !busy
  return (
    <div className="availability-selection-editor">
      <h3 className="availability-answer-label" id={labelId}>{availabilitySelectionLabel(selection)}</h3>
      <div className="availability-answer-actions">
        <div className="availability-response-group" aria-labelledby={labelId} role="group">
          <button type="button" className="availability-response" data-answer="available"
            aria-expanded={showTimes} aria-controls={hoursId} disabled={!ranges.length}
            onClick={() => setShowTimes(!showTimes)}>
            <Icon name="check" size={15} /> Set hours
          </button>
          <button type="button" className="availability-response" data-answer="maybe" aria-pressed={response === 'maybe'}
            title="Mark remaining times maybe" aria-disabled={!enabled} onClick={() => { if (enabled) commit(ranges, 'maybe', true) }}>
            <span aria-hidden="true">?</span> Maybe
          </button>
          <button type="button" className="availability-response" data-answer="unavailable" aria-pressed={response === 'unavailable'}
            title="Mark remaining times unavailable" aria-disabled={!enabled} onClick={() => { if (enabled) commit(ranges, 'unavailable', true) }}>
            <Icon name="close" size={15} /> Not available
          </button>
        </div>
        <div className="availability-answer-utilities">
          <button type="button" className="availability-editor-action" title={`Clear all answers for this ${selection.kind}`}
            aria-disabled={!enabled} onClick={() => { if (enabled) commit(ranges, 'unknown') }}>Clear {selection.kind}</button>
          <AvailabilityUndo {...{ undo, canUndo, busy }} />
        </div>
      </div>
      <div id={hoursId} hidden={!showTimes}>
        {showTimes && <AvailabilityEditor {...{ selection, index, calendar, zone, commit, busy, compact }} />}
      </div>
      {summary}
    </div>
  )
}

function editsFor(selection: AvailabilitySelection, personId: string) {
  return `${personId}:${selection.kind}:${selection.date}`
}

export function Availability({ actor, availability, participantIds, editAvailability, signIn, zone, zonePicker, compact = false, focusedSlot }: {
  actor: Profile | null
  availability: PersonAvailability[]
  participantIds: string[]
  editAvailability: (command: AvailabilityCommand, actorId: string) => Promise<{ undo: AvailabilityChange[] } | null>
  signIn: () => void
  zone: string
  zonePicker?: ReactNode
  compact?: boolean
  focusedSlot?: Interval
}) {
  const saved = availability.find(calendar => calendar.personId === actor?.id)
  const personal = useMemo(() => actor ? indexCalendar(saved) : undefined, [actor, saved])
  const index = useMemo(() => indexAvailability(availability, participantIds), [availability, participantIds])
  const [latest, setLatest] = useState<{ personId: string; changes: AvailabilityChange[] }>()
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const changes = latest?.personId === actor?.id ? latest?.changes : undefined

  async function save(command: AvailabilityCommand) {
    if (!actor || pending.current) return
    pending.current = true
    setBusy(true)
    setStatus('Saving…')
    try {
      const saved = await editAvailability(command, actor.id)
      if (!saved) {
        setStatus('Availability could not be saved.')
        return
      }
      if (command.type === 'restore-availability') {
        setLatest(undefined)
        setStatus(saved.undo.length ? 'Availability restored.' : 'No answers to restore.')
      } else {
        if (saved.undo.length) setLatest({ personId: actor.id, changes: saved.undo })
        setStatus(saved.undo.length ? 'Availability saved.' : 'No changes.')
      }
    } catch {
      setStatus('Availability could not be saved.')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }

  function commit(ranges: Interval[], status: AvailabilityStatus, preserveAvailable?: true) {
    void save({ type: 'edit-availability', ranges, status, preserveAvailable })
  }

  function undo() {
    if (changes?.length) void save({ type: 'restore-availability', changes })
  }

  return (
    <section className="availability-panel" aria-label="Availability">
      {(!compact || zonePicker) && (
        <header className="availability-panel-heading">
          {!compact && <h2>{actor ? 'My availability' : 'Availability'}</h2>}
          {zonePicker}
        </header>
      )}
      {focusedSlot && personal ? <div className="availability-selection-editor">
        <AvailabilityEditor {...{ focusedSlot, index, calendar: personal, zone, commit, busy, compact }}
          undoControl={<AvailabilityUndo {...{ undo, busy }} canUndo={Boolean(changes?.length)} />} />
      </div> : <AvailabilityMonthCalendar {...{ zone, index, compact }} personal={personal ?? undefined}>
        {(selection, summary) => actor && personal
          ? <AvailabilityAnswer key={editsFor(selection, actor.id)} {...{ selection, summary, index, calendar: personal, zone, commit, undo, busy, compact }}
            canUndo={Boolean(changes?.length)} />
          : <>{summary}<button type="button" className="forum-button availability-selection-action" onClick={signIn}>Sign in to mark availability</button></>}
      </AvailabilityMonthCalendar>}
      {actor && <p className="availability-save-status" role="status">{status}</p>}
    </section>
  )
}
