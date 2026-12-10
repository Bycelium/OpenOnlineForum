import { useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { applyAvailabilityEdit } from '../core/actions'
import type { Command, Interval } from '../core/model'
import { conferenceTimeZone, contains, mergeIntervals, wallTime } from '../core/time'
import { AvailabilityWeekCell, AvailabilityWeekGrid, AvailabilityWeekHeading, moveAvailabilityFocus } from './AvailabilityWeekCalendar'
import { intervalLabel, localDay, offsetLabel, personalAvailabilityWeek, weekStartForDate } from './availabilityTime'
import type { AvailabilityQuarter, AvailabilityWeek } from './availabilityTime'
import { Icon } from './Icon'
import type { ForumPanelProps } from './props'
import './availability-editor.css'

type Edit = Extract<Command, { type: 'edit-availability' }>
type RangeStart = { anchor: number; available: boolean }
type Drag = RangeStart & { pointerId: number; end: number }

function inRange(position: number, anchor: number, end: number) {
  return Math.min(anchor, end) <= position && position <= Math.max(anchor, end)
}

function wallClock(instant: string, zone: string) {
  return wallTime(instant, zone).slice(11)
}

function EditorWeek({ week, initialDay, preferredTime, ranges, commit, status }: {
  week: AvailabilityWeek
  initialDay: number
  preferredTime?: string
  ranges: Interval[]
  commit: (ranges: Interval[], available: boolean) => void
  status: string
}) {
  const pointer = useRef<Drag | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [rangeMode, setRangeMode] = useState(false)
  const [rangeStart, setRangeStart] = useState<RangeStart | null>(null)
  const [rangeEnd, setRangeEnd] = useState<number | null>(null)
  const [focused, setFocused] = useState<number | null>(null)
  const { zone } = week
  const slots = useMemo(() => week.days.map(({ slots }, day) => slots.map(quarter => {
    const startOffset = offsetLabel(quarter.start, zone)
    const endOffset = offsetLabel(quarter.end, zone)
    const location = zone === conferenceTimeZone ? zone : startOffset
    const label = `${intervalLabel(quarter, zone)}${startOffset === endOffset ? ` ${location}` : ''}`
    return {
      quarter,
      position: day * week.rowCount + quarter.row,
      label,
      startTime: wallClock(quarter.start, zone),
      endTime: wallClock(quarter.end, zone),
    }
  })), [week, zone])
  const daySlots = slots[initialDay]
  const conferenceSlot = preferredTime && daySlots.find(slot => Date.parse(slot.quarter.start) === Date.parse(preferredTime))
  const morning = daySlots.find(slot => slot.startTime >= '08:00') ?? daySlots[0]
  const initial = conferenceSlot || morning || slots.flat()[0]
  const initialRow = Math.max(0, initial.quarter.row - (conferenceSlot ? 4 : 0))
  const activePosition = focused ?? initial.position

  function isAvailable(quarter: AvailabilityQuarter) {
    return ranges.some(range => contains(range, quarter))
  }

  function commitRange(anchor: number, end: number, available: boolean) {
    commit(slots.flat().filter(slot => inRange(slot.position, anchor, end)).map(({ quarter }) => ({
      start: quarter.start, end: quarter.end,
    })), available)
  }

  function toggleRange(next: boolean) {
    setRangeMode(next)
    setRangeStart(null)
    setRangeEnd(null)
  }

  function choose(quarter: AvailabilityQuarter, position: number) {
    setFocused(position)
    if (!rangeMode) {
      commitRange(position, position, !isAvailable(quarter))
    } else if (rangeStart) {
      commitRange(rangeStart.anchor, position, rangeStart.available)
      toggleRange(false)
    } else {
      setRangeStart({ anchor: position, available: !isAvailable(quarter) })
      setRangeEnd(position)
    }
  }

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, position: number) {
    if (event.key === 'Escape' && rangeMode) {
      event.preventDefault()
      toggleRange(false)
      return
    }
    moveAvailabilityFocus(event, week, position)
  }

  function pointerPosition(element: Element | null) {
    const button = element?.closest<HTMLButtonElement>('[data-availability-position]')
    return button ? Number(button.dataset.availabilityPosition) : undefined
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (rangeMode || event.pointerType !== 'mouse' || event.button !== 0) return
    const position = pointerPosition(event.target as Element)
    const slot = slots.flat().find(candidate => candidate.position === position)
    if (!slot) return
    event.preventDefault()
    event.currentTarget.querySelector<HTMLButtonElement>(`[data-availability-position="${slot.position}"]`)?.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    const next = { pointerId: event.pointerId, anchor: slot.position, end: slot.position, available: !isAvailable(slot.quarter) }
    pointer.current = next
    setDrag(next)
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const current = pointer.current
    if (current?.pointerId !== event.pointerId) return
    const target = document.elementFromPoint(event.clientX, event.clientY)
    if (!event.currentTarget.contains(target)) return
    const end = pointerPosition(target)
    if (end === undefined || end === current.end) return
    const next = { ...current, end }
    pointer.current = next
    setDrag(next)
  }

  function clearDrag(event: PointerEvent<HTMLDivElement>) {
    if (pointer.current?.pointerId !== event.pointerId) return
    pointer.current = null
    setDrag(null)
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>) {
    const current = pointer.current
    if (current?.pointerId !== event.pointerId) return
    commitRange(current.anchor, current.end, current.available)
    clearDrag(event)
  }

  const selection = drag ?? (rangeStart && { ...rangeStart, end: rangeEnd ?? rangeStart.anchor })
  return (
    <>
      <div className="availability-editor-controls">
        <div className="availability-editor-actions">
          <button type="button" className="forum-button" aria-pressed={rangeMode} onClick={() => toggleRange(!rangeMode)}>
            Select a range
          </button>
          <span className="availability-editor-key">
            <span className="availability-personal-mark" aria-hidden="true"><Icon name="check" size={11} /></span> Available
          </span>
          <p className="availability-editor-status" role="status">{status}</p>
        </div>
        <p className="availability-editor-help">
          {rangeMode ? rangeStart ? 'Choose the last time in the range.' : 'Choose the first time in the range.'
            : <>
              <span className="availability-editor-help-touch">Tap a time to mark or clear it.</span>
              <span className="availability-editor-help-mouse">Click or drag to mark or clear times.</span>
              {' '}Use arrow keys to move between times.
            </>}
        </p>
      </div>
      <AvailabilityWeekGrid week={week} initialDay={initialDay} initialRow={initialRow}>
        <div className="availability-week-days availability-editor-grid" role="group" aria-label="Personal availability times"
          onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={finishDrag}
          onPointerCancel={clearDrag} onLostPointerCapture={clearDrag}>
          {slots.map((times, day) => {
            const cells = times.map(slot => {
              const available = isAvailable(slot.quarter)
              const inSelection = selection && inRange(slot.position, selection.anchor, selection.end)
              return { ...slot, marked: inSelection ? selection.available : available, clearing: inSelection && !selection.available }
            })
            const ends = new Map<number, string>()
            let start = 0
            cells.forEach(({ quarter, marked, endTime }, index) => {
              if (!marked) return
              const previous = cells[index - 1]
              if (!previous?.marked || previous.quarter.end !== quarter.start || previous.quarter.row + 1 !== quarter.row) start = index
              ends.set(start, endTime)
            })
            return (
              <div className="availability-week-day" key={week.days[day].date}>
                {cells.map(({ quarter, position, label, startTime, marked, clearing }, index) => {
                  const end = ends.get(index)
                  return (
                    <AvailabilityWeekCell key={quarter.start} quarter={quarter} aria-label={label} title={label}
                      data-availability-position={position} data-marked={marked || undefined} data-clearing={clearing || undefined}
                      tabIndex={position === activePosition ? 0 : -1} aria-pressed={marked}
                      onFocus={() => { setFocused(position); if (rangeStart) setRangeEnd(position) }}
                      onPointerEnter={() => { if (rangeStart) setRangeEnd(position) }}
                      onKeyDown={event => moveFocus(event, position)}
                      onClick={() => choose(quarter, position)}>
                      {end && <span className="availability-editor-run" aria-hidden="true">
                        <Icon name="check" size={11} />
                        <span>{startTime}–{end}</span>
                      </span>}
                    </AvailabilityWeekCell>
                  )
                })}
              </div>
            )
          })}
        </div>
      </AvailabilityWeekGrid>
    </>
  )
}

export function AvailabilityEditor({ event, dispatch, zone, saved, visible }: Pick<ForumPanelProps, 'event' | 'dispatch' | 'zone'> & {
  saved: Interval[]
  visible: boolean
}) {
  const pending = useRef<Edit[]>([])
  const [edits, setEdits] = useState<Edit[]>([])
  const [status, setStatus] = useState('')
  const [date, setDate] = useState('')
  const today = localDay(new Date().toISOString(), zone)
  const firstWindow = useMemo(() => event.windows.toSorted((a, b) => Date.parse(a.start) - Date.parse(b.start))[0], [event.windows])
  const firstDate = firstWindow && localDay(firstWindow.start, zone)
  const selectedDate = date || firstDate || today
  const selectedWeek = weekStartForDate(selectedDate)
  const week = useMemo(() => visible && personalAvailabilityWeek(selectedWeek, zone), [selectedWeek, zone, visible])
  const ranges = useMemo(() => edits.reduce((current, edit) => applyAvailabilityEdit(current, edit), saved), [edits, saved])

  async function persist() {
    let failed = false
    while (pending.current.length) {
      const saved = await dispatch(pending.current[0]).catch(() => false)
      if (!saved) failed = true
      pending.current.shift()
      setEdits([...pending.current])
    }
    setStatus(failed ? 'Some changes could not be saved.' : 'Availability saved.')
  }

  function commit(ranges: Interval[], available: boolean) {
    const merged = mergeIntervals(ranges)
    if (!merged.length) return
    pending.current.push({ type: 'edit-availability', available, ranges: merged })
    setEdits([...pending.current])
    if (pending.current.length > 1) return
    setStatus('Saving availability…')
    void persist()
  }

  if (!week) return null
  const initialDay = week.days.findIndex(day => day.date === selectedDate)
  return (
    <div className="availability-calendar">
      <p className="availability-notice">Your calendar is shared across forums. Changes save automatically.</p>
      <AvailabilityWeekHeading week={week} previous={weekStartForDate(selectedWeek, -1)}
        next={weekStartForDate(selectedWeek, 1)} onChange={setDate} dateControl={
          <>
            <label className="availability-week-picker">
              <span>Go to date</span>
              <input type="date" value={selectedDate} onChange={event => { if (event.currentTarget.value) setDate(event.currentTarget.value) }} />
            </label>
            <button type="button" className="forum-button availability-current-week" onClick={() => setDate(today)}>This week</button>
          </>
        } />
      <EditorWeek key={`${selectedDate}:${zone}`} week={week} initialDay={initialDay}
        preferredTime={selectedDate === firstDate ? firstWindow?.start : undefined} ranges={ranges} commit={commit} status={status} />
    </div>
  )
}
