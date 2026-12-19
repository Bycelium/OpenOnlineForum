import { useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react'
import { availabilityCountsFor, availabilityStatusAt } from './calendar'
import type { indexAvailability, indexCalendar } from './calendar'
import type { AvailabilityStatus } from './model'
import type { Interval } from '../time'
import { conferenceTimeZone, overlaps, quarterHour, wallTime } from '../time'
import { AvailabilityWeekCell, AvailabilityWeekGrid, moveAvailabilityFocus } from './browse_availability_week'
import { availabilityCountLabel, availabilityHeatmapLevel, calendarDate, intervalLabel, localDay, offsetLabel, personalAvailabilityWeek } from './measure_availability'
import type { AvailabilityQuarter, AvailabilityWeek } from './measure_availability'
import type { AvailabilitySelection } from './browse_availability_month'
import { Icon } from '../shared/icon'
import './edit_availability.css'
import './view_availability_heatmap.css'

type RangeStart = { anchor: number; available: boolean }
type Drag = RangeStart & { pointerId: number; end: number }

function inRange(position: number, anchor: number, end: number) {
  return Math.min(anchor, end) <= position && position <= Math.max(anchor, end)
}

function wallClock(instant: string, zone: string) {
  return wallTime(instant, zone).slice(11)
}

function EditorWeek({ week, initialDay, preferredTime, calendar, index, busy, compact, commit, focusedSlot, undoControl }: {
  week: AvailabilityWeek
  initialDay: number
  preferredTime?: string
  calendar: ReturnType<typeof indexCalendar>
  index: ReturnType<typeof indexAvailability>
  busy: boolean
  compact: boolean
  commit: (ranges: Interval[], status: AvailabilityStatus) => void
  focusedSlot?: Interval
  undoControl?: ReactNode
}) {
  const pointer = useRef<Drag | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [rangeMode, setRangeMode] = useState(false)
  const [rangeStart, setRangeStart] = useState<RangeStart | null>(null)
  const [rangeEnd, setRangeEnd] = useState<number | null>(null)
  const [focused, setFocused] = useState<number | null>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  const keysId = useId()
  const initialDayIndex = useRef(initialDay).current
  const initialTime = useRef(preferredTime).current
  const { zone } = week
  const slots = useMemo(() => week.days.map(({ slots }, day) => slots.map(quarter => {
    const startOffset = offsetLabel(quarter.start, zone)
    const endOffset = offsetLabel(quarter.end, zone)
    const location = zone === conferenceTimeZone ? zone : startOffset
    const label = `${intervalLabel(quarter, zone)}${startOffset === endOffset ? ` ${location}` : ''}`
    const counts = availabilityCountsFor(index, quarter)
    return {
      quarter,
      position: day * week.rowCount + quarter.row,
      label,
      counts,
      countLabel: availabilityCountLabel(counts),
      startTime: wallClock(quarter.start, zone),
      endTime: wallClock(quarter.end, zone),
    }
  })), [index, week, zone])
  const allSlots = useMemo(() => slots.flat(), [slots])
  const hourRows = useMemo(() => new Set(week.axis.map(({ row }) => row)), [week])
  const byPosition = useMemo(() => new Map(allSlots.map(slot => [slot.position, slot])), [allSlots])
  const daySlots = slots[initialDayIndex]
  const conferenceSlot = initialTime && daySlots.find(slot => slot.quarter.start === initialTime)
  const morning = daySlots.find(slot => slot.startTime >= '08:00') ?? daySlots[0]
  const initial = conferenceSlot || morning || allSlots[0]
  const initialRow = Math.max(0, (initial?.quarter.row ?? 0) - (conferenceSlot && !focusedSlot ? 4 : 0))
  const firstDay = initial ? Math.floor(initial.position / week.rowCount) : initialDayIndex
  const activePosition = focused ?? initial?.position
  const inspected = byPosition.get(hovered ?? focused ?? -1)

  function isAvailable(quarter: AvailabilityQuarter) {
    return availabilityStatusAt(calendar, quarter) === 'available'
  }

  function commitRange(anchor: number, end: number, available: boolean) {
    commit(allSlots.filter(slot => inRange(slot.position, anchor, end)).map(({ quarter }) => ({
      start: quarter.start, end: quarter.end,
    })), available ? 'available' : 'unknown')
  }

  function toggleRange(next: boolean) {
    setRangeMode(next)
    setRangeStart(null)
    setRangeEnd(null)
  }

  function choose(quarter: AvailabilityQuarter, position: number) {
    setFocused(position)
    if (busy) return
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
      event.stopPropagation()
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
    if (busy || rangeMode || event.pointerType !== 'mouse' || event.button !== 0) return
    const position = pointerPosition(event.target as Element)
    const slot = byPosition.get(position ?? -1)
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
      <div className="availability-editor-actions">
        <button type="button" className="availability-editor-action availability-range-action"
          aria-pressed={rangeMode} onClick={() => toggleRange(!rangeMode)}>
          Select a range
        </button>
        <p className="availability-editor-help" role="status">{rangeMode
          ? rangeStart ? 'Choose the last time.' : 'Choose the first time.'
          : <>
            <span className="availability-editor-help-touch">Tap to add. Tap green to erase.</span>
            <span className="availability-editor-help-mouse">Drag to add. Start on green to erase.</span>
          </>}</p>
        {undoControl}
      </div>
      <p className="forum-sr-only" id={keysId}>Use arrow keys to move and Enter to add or erase time.</p>
      <AvailabilityWeekGrid week={week} initialDay={firstDay} initialRow={initialRow} compact={compact}>
        <div className="availability-week-days availability-editor-grid" role="group" aria-label="Availability calendar times" aria-describedby={keysId}
          onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={finishDrag}
          onPointerCancel={clearDrag} onLostPointerCapture={clearDrag} onPointerLeave={() => setHovered(null)}>
          {slots.map((times, day) => {
            const cells = times.map(slot => {
              const savedStatus = availabilityStatusAt(calendar, slot.quarter)
              const inSelection = selection && inRange(slot.position, selection.anchor, selection.end)
              return { ...slot, status: inSelection ? selection.available ? 'available' : 'unknown' : savedStatus, clearing: inSelection && !selection.available }
            })
            const ends = new Map<number, string>()
            let start = 0
            cells.forEach(({ quarter, status, endTime }, index) => {
              if (status !== 'available') return
              const previous = cells[index - 1]
              if (previous?.status !== 'available' || previous.quarter.end !== quarter.start || previous.quarter.row + 1 !== quarter.row) start = index
              ends.set(start, endTime)
            })
            return (
              <div className="availability-week-day" key={week.days[day].date}>
                {cells.map(({ quarter, position, label, startTime, status, clearing, counts, countLabel }, index) => {
                  const end = ends.get(index)
                  const level = availabilityHeatmapLevel(counts)
                  const personal = { available: 'Available', maybe: 'Maybe', unavailable: 'Not available', unknown: 'Unanswered' }[status]
                  const inSlot = focusedSlot && overlaps(quarter, focusedSlot)
                  const previous = cells[index - 1]?.quarter
                  const next = cells[index + 1]?.quarter
                  const slotStart = inSlot && (!previous || previous.row + 1 !== quarter.row || !overlaps(previous, focusedSlot))
                  const slotEnd = inSlot && (!next || next.row - 1 !== quarter.row || !overlaps(next, focusedSlot))
                  const description = `${label}.${inSlot ? ' Selected booking slot.' : ''} My answer: ${personal}. ${countLabel}`
                  const startOfRun = cells[index - 1]?.status !== status || cells[index - 1]?.quarter.row + 1 !== quarter.row
                  return (
                    <AvailabilityWeekCell key={quarter.start} quarter={quarter} className="availability-aggregate" aria-label={description} title={description}
                      data-availability-position={position} data-personal={status} data-run-start={startOfRun || undefined} data-clearing={clearing || undefined}
                      data-booking-slot={inSlot || undefined} data-booking-slot-start={slotStart || undefined} data-booking-slot-end={slotEnd || undefined}
                      data-hour={hourRows.has(quarter.row) || undefined} data-availability-intensity={level.intensity} data-availability-answered={level.answered}
                      tabIndex={position === activePosition ? 0 : -1} aria-pressed={status === 'available'}
                      onFocus={() => { setFocused(position); setHovered(null); if (rangeStart) setRangeEnd(position) }}
                      onPointerEnter={event => {
                        if (rangeStart) setRangeEnd(position)
                        if (event.pointerType === 'mouse' && !pointer.current) setHovered(position)
                      }}
                      onKeyDown={event => moveFocus(event, position)}
                      onClick={() => choose(quarter, position)}>
                      {end && <span className="availability-editor-run" aria-hidden="true">
                        <Icon name="check" size={11} />
                        <span>{startTime}–{end}</span>
                      </span>}
                      {startOfRun && (status === 'maybe' || status === 'unavailable') && <span className="availability-quarter-status" aria-hidden="true">{status === 'maybe' ? '?' : '×'}</span>}
                      {level.answered && <span className="availability-heatmap-count" aria-hidden="true">{counts.full}</span>}
                    </AvailabilityWeekCell>
                  )
                })}
              </div>
            )
          })}
        </div>
      </AvailabilityWeekGrid>
      <p className="availability-quarter-detail">{inspected && <>
        <strong>{inspected.label}</strong> · {availabilityHeatmapLevel(inspected.counts).answered ? `${inspected.counts.full} confirmed` : 'No responses'}
      </>}</p>
    </>
  )
}

function slotDates(slot: Interval, zone: string) {
  let first = localDay(slot.start, zone)
  let last = first
  const end = Date.parse(slot.end)
  for (let instant = Date.parse(slot.start) + quarterHour; instant < end; instant += quarterHour) {
    const day = localDay(new Date(instant).toISOString(), zone)
    if (day < first) first = day
    if (day > last) last = day
  }
  const count = 1 + (calendarDate(last).getTime() - calendarDate(first).getTime()) / (24 * 60 * 60 * 1_000)
  return { first, count }
}

export function AvailabilityEditor({ selection, focusedSlot, zone, index, calendar, busy, compact, commit, undoControl }: {
  zone: string
  index: ReturnType<typeof indexAvailability>
  calendar: ReturnType<typeof indexCalendar>
  busy: boolean
  compact: boolean
  commit: (ranges: Interval[], status: AvailabilityStatus) => void
  undoControl?: ReactNode
} & ({ selection: AvailabilitySelection; focusedSlot?: never } | { focusedSlot: Interval; selection?: never })) {
  const { first, count } = focusedSlot ? slotDates(focusedSlot, zone) : { first: selection.date, count: selection.days.length }
  const preferredTime = focusedSlot ? new Date(focusedSlot.start).toISOString() : selection.best?.start
  const week = useMemo(() => personalAvailabilityWeek(first, zone, count), [first, count, zone])
  const initialDay = Math.max(0, week.days.findIndex(day => day.slots.some(slot => slot.start === preferredTime)))
  return (
    <div className="availability-editor" data-slot-context={Boolean(focusedSlot) || undefined}>
      <EditorWeek key={`${first}:${zone}:${focusedSlot?.start ?? ''}`}
        {...{ week, initialDay, preferredTime, calendar, index, busy, compact, commit, focusedSlot, undoControl }} />
    </div>
  )
}
