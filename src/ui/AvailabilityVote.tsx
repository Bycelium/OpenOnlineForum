import { useMemo, useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { applyAvailabilityEdit } from '../core/actions'
import type { Availability, AvailabilityEdit, Interval, PollWindow } from '../core/model'
import { contains, formatDate, mergeIntervals, wallTime } from '../core/time'
import { offsetLabel } from './availabilityTime'
import './availabilityVote.css'

interface Quarter {
  slot: Interval
  index: number
  minute: string
  label: string
}

interface Hour {
  time: string
  offset: string
  quarters: Quarter[]
}

function quarterHours(slots: Interval[], zone: string) {
  const hours: Hour[] = []

  slots.forEach((slot, index) => {
    const start = wallTime(slot.start, zone)
    const end = wallTime(slot.end, zone)
    const offset = offsetLabel(slot.start, zone)
    const hourTime = `${start.slice(11, 13)}:00`
    const nextDate = start.slice(0, 10) === end.slice(0, 10) ? '' : `${formatDate(slot.end, zone)}, `
    const label = `Available from ${start.slice(11)} ${offset} to ${nextDate}${end.slice(11)} ${offsetLabel(slot.end, zone)}`
    const quarter = { slot, index, minute: start.slice(14), label }
    const hour = hours.at(-1)
    if (hour?.time === hourTime && hour.offset === offset) hour.quarters.push(quarter)
    else hours.push({ time: hourTime, offset, quarters: [quarter] })
  })

  return hours
}

interface Paint {
  pointer: number
  anchor: number
  end: number
  available: boolean
}

function QuarterHours({ slots, zone, ranges, canRespond, commit }: {
  slots: Interval[]
  zone: string
  ranges: Interval[]
  canRespond: boolean
  commit: (edit: AvailabilityEdit) => void
}) {
  const hours = useMemo(() => quarterHours(slots, zone), [slots, zone])
  const painting = useRef<Paint | null>(null)
  const [preview, setPreview] = useState<Paint | null>(null)

  function isAvailable(slot: Interval) {
    return ranges.some(range => contains(range, slot))
  }

  function updatePaint(paint: Paint | null) {
    painting.current = paint
    setPreview(paint)
  }

  function startPaint(event: PointerEvent<HTMLDivElement>) {
    if (!canRespond || event.pointerType !== 'mouse' || event.button !== 0) return
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('button[data-quarter]')
    if (!button) return

    const anchor = Number(button.dataset.index)
    event.preventDefault()
    button.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    updatePaint({ pointer: event.pointerId, anchor, end: anchor, available: !isAvailable(slots[anchor]) })
  }

  function movePaint(event: PointerEvent<HTMLDivElement>) {
    const paint = painting.current
    if (paint?.pointer !== event.pointerId) return
    const cell = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('button[data-quarter]')
    if (!cell || !event.currentTarget.contains(cell)) return

    const end = Number(cell.dataset.index)
    if (end !== paint.end) updatePaint({ ...paint, end })
  }

  function finishPaint(event: PointerEvent<HTMLDivElement>) {
    const paint = painting.current
    if (paint?.pointer !== event.pointerId) return
    updatePaint(null)
    const first = Math.min(paint.anchor, paint.end)
    const last = Math.max(paint.anchor, paint.end)
    commit({ ranges: mergeIntervals(slots.slice(first, last + 1)), available: paint.available })
  }

  function cancelPaint(event: PointerEvent<HTMLDivElement>) {
    if (painting.current?.pointer === event.pointerId) updatePaint(null)
  }

  function pressed({ index, slot }: Quarter) {
    if (preview && index >= Math.min(preview.anchor, preview.end) && index <= Math.max(preview.anchor, preview.end)) {
      return preview.available
    }
    return isAvailable(slot)
  }

  return (
    <div className="availability-vote-hours" onPointerDown={startPaint} onPointerMove={movePaint}
      onPointerUp={finishPaint} onPointerCancel={cancelPaint} onLostPointerCapture={cancelPaint}>
      {hours.map((hour) => {
        const repeated = hours.some(other => other !== hour && other.time === hour.time)
        const heading = repeated ? `${hour.time} ${hour.offset}` : hour.time
        return (
          <div className="availability-vote-hour" key={hour.quarters[0].slot.start} role="group" aria-label={heading}>
            <span className="availability-vote-hour-label" aria-hidden="true">{hour.time}{repeated && <small>{hour.offset}</small>}</span>
            {hour.quarters.map(quarter => (
              <button className="availability-vote-quarter" key={quarter.slot.start} type="button"
                data-quarter={quarter.slot.start} data-index={quarter.index} aria-label={quarter.label}
                title={quarter.label} aria-pressed={pressed(quarter)} disabled={!canRespond}
                style={{ gridColumn: 2 + Math.floor(Number(quarter.minute) / 15) }}
                onClick={() => commit({ ranges: [quarter.slot], available: !isAvailable(quarter.slot) })}>
                <span>:{quarter.minute}</span>
              </button>
            ))}
          </div>
        )
      })}
    </div>
  )
}

export function AvailabilityVote({ window, day, daySlots, zone, vote, canRespond, save }: {
  window: PollWindow
  day: string
  daySlots: Interval[]
  zone: string
  vote?: Availability
  canRespond: boolean
  save: (edit: AvailabilityEdit) => Promise<boolean>
}) {
  const pending = useRef<AvailabilityEdit[]>([])
  const [edits, setEdits] = useState<AvailabilityEdit[]>([])
  const [status, setStatus] = useState('')
  const ranges = edits.reduce(applyAvailabilityEdit, vote?.ranges ?? [])

  async function persist() {
    let failed = false
    while (pending.current.length) {
      const saved = await save(pending.current[0]).catch(() => false)
      if (!saved) failed = true
      pending.current.shift()
      setEdits([...pending.current])
    }
    setStatus(failed ? 'Some changes could not be saved.' : 'Availability saved.')
  }

  function commit(edit: AvailabilityEdit) {
    if (!canRespond) return
    pending.current.push(edit)
    setEdits([...pending.current])
    if (pending.current.length > 1) return
    setStatus('Saving availability…')
    void persist()
  }

  const wholeWindow = { start: window.start, end: window.end }
  let response = 'No response yet.'
  if (vote || edits.length) {
    if (ranges.length === 0) response = 'Unavailable for the whole window.'
    else if (ranges.some(range => contains(range, window))) response = 'Available for the whole window.'
    else response = 'Partly available.'
  }

  return (
    <div className="availability-vote">
      {canRespond && (
        <>
          <div className="availability-vote-actions">
            <button type="button" className="forum-button" onClick={() => commit({ ranges: [wholeWindow], available: true })}>Whole window available</button>
            <button type="button" className="forum-button" onClick={() => commit({ ranges: [wholeWindow], available: false })}>Whole window unavailable</button>
          </div>
          <p className="availability-vote-help">
            <span className="availability-vote-help-touch">Tap quarters to mark your availability in blue.</span>
            <span className="availability-vote-help-mouse">Click or drag across quarters to mark your availability in blue.</span>
          </p>
        </>
      )}
      <QuarterHours key={`${day}:${zone}:${canRespond}`} slots={daySlots} zone={zone} ranges={ranges} canRespond={canRespond} commit={commit} />
      <p className="availability-vote-status" role="status">{status ? `${status} ` : ''}{response}</p>
    </div>
  )
}
