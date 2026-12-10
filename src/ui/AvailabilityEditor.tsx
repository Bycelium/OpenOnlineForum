import { useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { applyAvailabilityEdit } from '../core/actions'
import type { Availability, Command, Interval } from '../core/model'
import { conferenceTimeZone, contains, mergeIntervals, wallTime } from '../core/time'
import { AvailabilityWeekCell, AvailabilityWeekGrid, AvailabilityWeekHeading, moveAvailabilityFocus } from './AvailabilityWeekCalendar'
import { availabilityCountLabel, availabilityHeatmapLevel, conferenceAvailabilityQuarters, intervalLabel, offsetLabel, personalAvailabilityWeek, weekStartForDate } from './availabilityTime'
import type { AvailabilityQuarter, AvailabilityWeek, ConferenceQuarter } from './availabilityTime'
import { Icon } from './Icon'
import type { ForumPanelProps } from './props'
import './availability-editor.css'
import './availability-heatmap.css'

type Edit = Extract<Command, { type: 'edit-availability' }>
type RangeStart = { anchor: number; available: boolean }
type Drag = RangeStart & { pointerId: number; end: number }

function inRange(position: number, anchor: number, end: number) {
  return Math.min(anchor, end) <= position && position <= Math.max(anchor, end)
}

function wallClock(instant: string, zone: string) {
  return wallTime(instant, zone).slice(11)
}

function EditorWeek({ week, initialDay, preferredTime, ranges, counts, canEdit, commit, status }: {
  week: AvailabilityWeek
  initialDay: number
  preferredTime?: string
  ranges: Interval[]
  counts: ReadonlyMap<string, ConferenceQuarter>
  canEdit: boolean
  commit: (ranges: Interval[], available: boolean) => void
  status: string
}) {
  const pointer = useRef<Drag | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [rangeMode, setRangeMode] = useState(false)
  const [rangeStart, setRangeStart] = useState<RangeStart | null>(null)
  const [rangeEnd, setRangeEnd] = useState<number | null>(null)
  const [focused, setFocused] = useState<number | null>(null)
  const [hovered, setHovered] = useState<number | null>(null)
  const { zone } = week
  const slots = useMemo(() => week.days.map(({ slots }, day) => slots.map(quarter => {
    const startOffset = offsetLabel(quarter.start, zone)
    const endOffset = offsetLabel(quarter.end, zone)
    const location = zone === conferenceTimeZone ? zone : startOffset
    const label = `${intervalLabel(quarter, zone)}${startOffset === endOffset ? ` ${location}` : ''}`
    const conference = counts.get(quarter.start)
    return {
      quarter,
      position: day * week.rowCount + quarter.row,
      label,
      conference,
      countLabel: conference && availabilityCountLabel(conference.counts),
      startTime: wallClock(quarter.start, zone),
      endTime: wallClock(quarter.end, zone),
    }
  })), [counts, week, zone])
  const daySlots = slots[initialDay]
  const conferenceSlot = preferredTime && daySlots.find(slot => Date.parse(slot.quarter.start) === Date.parse(preferredTime))
  const morning = daySlots.find(slot => slot.startTime >= '08:00') ?? daySlots[0]
  const initial = conferenceSlot || morning || slots.flat()[0]
  const initialRow = Math.max(0, (initial?.quarter.row ?? 0) - (conferenceSlot ? 4 : 0))
  const firstDay = initial ? Math.floor(initial.position / week.rowCount) : initialDay
  const activePosition = focused ?? initial?.position
  const inspected = slots.flat().find(slot => slot.position === (hovered ?? focused))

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
    if (!canEdit) return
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
    if (!canEdit || rangeMode || event.pointerType !== 'mouse' || event.button !== 0) return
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
        {canEdit && (
          <div className="availability-editor-actions">
            <button type="button" className="forum-button" aria-pressed={rangeMode} onClick={() => toggleRange(!rangeMode)}>
              Select a range
            </button>
            <span className="availability-editor-key">
              <span className="availability-personal-mark" aria-hidden="true"><Icon name="check" size={11} /></span> My availability
            </span>
            <p className="availability-editor-status" role="status">{status}</p>
          </div>
        )}
        {canEdit && <p className="availability-editor-help">
          {rangeMode ? rangeStart ? 'Choose the last time in the range.' : 'Choose the first time in the range.'
            : <>
              <span className="availability-editor-help-touch">Tap a time to mark or clear it.</span>
              <span className="availability-editor-help-mouse">Click or drag to mark or clear times.</span>
              {' '}Use arrow keys to move between times.
            </>}
        </p>}
        {counts.size > 0 && (
          <div className="availability-editor-conference">
            <div className="availability-editor-actions">
              <strong>Conference availability</strong>
              <span className="availability-editor-key"><span className="availability-heatmap-swatch" data-intensity="2" data-proposed aria-hidden="true" />Proposed time</span>
              <span className="availability-editor-key"><span className="availability-heatmap-swatch" data-intensity="2" aria-hidden="true" />Nearby time</span>
              <span className="availability-editor-key"><span className="availability-heatmap-swatch" data-intensity="0" data-answered="false" aria-hidden="true" />Unanswered</span>
            </div>
            <p className="availability-heatmap-detail">
              {inspected?.countLabel ? <><strong>{inspected.label}</strong> · {inspected.countLabel}</> : 'Focus or hover over a time to see its response counts.'}
            </p>
          </div>
        )}
      </div>
      {!canEdit && !counts.size ? <p className="forum-empty">No conference availability counts for this week.</p> : (
      <AvailabilityWeekGrid week={week} initialDay={firstDay} initialRow={initialRow} showTimeZone={false}>
        <div className="availability-week-days availability-editor-grid" role="group" data-editable={canEdit || undefined}
          aria-label={canEdit ? 'Availability calendar times' : 'Conference availability times'}
          onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={finishDrag}
          onPointerCancel={clearDrag} onLostPointerCapture={clearDrag} onPointerLeave={() => setHovered(null)}>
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
                {cells.map(({ quarter, position, label, startTime, marked, clearing, conference, countLabel }, index) => {
                  const end = ends.get(index)
                  const level = conference && availabilityHeatmapLevel(conference.counts)
                  const proposed = Boolean(conference?.windowIds.length)
                  const description = countLabel ? `${label}. ${proposed ? 'Proposed time' : 'Nearby time'}. ${countLabel}` : label
                  return (
                    <AvailabilityWeekCell key={quarter.start} quarter={quarter} aria-label={description} title={description}
                      data-availability-position={position} data-marked={marked || undefined} data-clearing={clearing || undefined}
                      data-intensity={level?.intensity} data-answered={level?.answered} data-proposed={proposed || undefined}
                      tabIndex={position === activePosition ? 0 : -1} aria-pressed={canEdit ? marked : undefined}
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
                      {conference && level?.answered && (
                        <span className="availability-heatmap-count" aria-hidden="true">{conference.counts.full}</span>
                      )}
                    </AvailabilityWeekCell>
                  )
                })}
              </div>
            )
          })}
        </div>
      </AvailabilityWeekGrid>
      )}
    </>
  )
}

export function AvailabilityEditor({ event, dispatch, zone, availability, saved, visible, canEdit, today, selectedDate, preferredTime,
  comparisonWindowId, onDateChange }: Pick<ForumPanelProps, 'event' | 'dispatch' | 'zone'> & {
  availability: Availability[]
  saved: Interval[]
  visible: boolean
  canEdit: boolean
  today: string
  selectedDate: string
  preferredTime?: string
  comparisonWindowId?: string
  onDateChange: (date: string) => void
}) {
  const pending = useRef<Edit[]>([])
  const [edits, setEdits] = useState<Edit[]>([])
  const [status, setStatus] = useState('')
  const selectedWeek = weekStartForDate(selectedDate)
  const personalWeek = useMemo(() => visible ? personalAvailabilityWeek(selectedWeek, zone) : undefined, [selectedWeek, zone, visible])
  const counts = useMemo(() => personalWeek && conferenceAvailabilityQuarters(event, personalWeek, availability, comparisonWindowId),
    [event, personalWeek, availability, comparisonWindowId])
  const week = useMemo(() => !personalWeek || !counts || canEdit ? personalWeek : {
    ...personalWeek,
    days: personalWeek.days.map(day => ({ ...day, slots: day.slots.filter(slot => counts.has(slot.start)) })),
  }, [personalWeek, counts, canEdit])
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

  if (!week || !counts) return null
  const initialDay = week.days.findIndex(day => day.date === selectedDate)
  return (
    <div className="availability-calendar">
      {canEdit && <p className="availability-notice">Your calendar is shared across forums. Changes save automatically.</p>}
      <AvailabilityWeekHeading week={week} previous={weekStartForDate(selectedWeek, -1)}
        next={weekStartForDate(selectedWeek, 1)} onChange={onDateChange} dateControl={
          <>
            <label className="availability-week-picker">
              <span>Go to date</span>
              <input type="date" value={selectedDate} onChange={event => { if (event.currentTarget.value) onDateChange(event.currentTarget.value) }} />
            </label>
            {canEdit && <button type="button" className="forum-button availability-current-week" onClick={() => onDateChange(today)}>This week</button>}
          </>
        } />
      <EditorWeek key={`${selectedDate}:${zone}`} week={week} initialDay={initialDay} counts={counts} canEdit={canEdit}
        preferredTime={preferredTime} ranges={ranges} commit={commit} status={status} />
    </div>
  )
}
