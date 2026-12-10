import { useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { applyAvailabilityEdit } from '../core/actions'
import type { Command, Interval, PollWindow } from '../core/model'
import { contains, formatTime, mergeIntervals } from '../core/time'
import { availabilityCountLabel } from './AvailabilityHeatmap'
import { AvailabilityWeekCell, AvailabilityWeekGrid } from './AvailabilityWeekCalendar'
import { intervalLabel } from './availabilityTime'
import type { AvailabilityQuarter, AvailabilityWeek } from './availabilityTime'
import { Icon } from './Icon'
import type { ForumPanelProps } from './props'
import './availabilityVote.css'

type Vote = Extract<Command, { type: 'vote' }>
type RangeStart = { anchor: number; available: boolean }
type Drag = RangeStart & { pointerId: number; end: number }
type Mode = 'edit' | 'range' | 'inspect'

function voteFor(ranges: Interval[], available: boolean, windows: PollWindow[]): Vote {
  const merged = mergeIntervals(ranges)
  const edits = windows.flatMap(window => {
    const start = Date.parse(window.start)
    const end = Date.parse(window.end)
    const covered = merged.flatMap(range => {
      const from = Math.max(start, Date.parse(range.start))
      const until = Math.min(end, Date.parse(range.end))
      if (from >= until) return []
      return [{ start: new Date(from).toISOString(), end: new Date(until).toISOString() }]
    })
    return covered.length ? [{ windowId: window.id, ranges: covered }] : []
  })
  return { type: 'vote', available, edits }
}

function inRange(position: number, anchor: number, end: number) {
  return Math.min(anchor, end) <= position && position <= Math.max(anchor, end)
}

function WeekVote({ week, zone, canRespond, ranges, commit, status }: {
  week: AvailabilityWeek
  zone: string
  canRespond: boolean
  ranges: Interval[]
  commit: (ranges: Interval[], available: boolean) => void
  status: string
}) {
  const grid = useRef<HTMLDivElement>(null)
  const pointer = useRef<Drag | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [mode, setMode] = useState<Mode>('edit')
  const [rangeStart, setRangeStart] = useState<RangeStart | null>(null)
  const [rangeEnd, setRangeEnd] = useState<number | null>(null)
  const [focused, setFocused] = useState<number | null>(null)
  const [windowId, setWindowId] = useState('')
  const slots = week.days.flatMap((day, index) => day.slots.map(quarter => ({
    quarter, position: index * week.rowCount + quarter.row,
  })))
  const activePosition = focused ?? slots[0]?.position
  const inspected = slots.find(slot => slot.position === focused)?.quarter
  const wholeWindow = week.windows.find(window => window.id === windowId) ?? week.windows[0]
  const activeMode = canRespond ? mode : 'inspect'

  function isAvailable(quarter: AvailabilityQuarter) {
    return ranges.some(range => contains(range, quarter))
  }

  function commitRange(anchor: number, end: number, available: boolean) {
    commit(slots.filter(slot => inRange(slot.position, anchor, end)).map(slot => ({
      start: slot.quarter.start, end: slot.quarter.end,
    })), available)
  }

  function setActiveMode(next: Mode) {
    setMode(next)
    setRangeStart(null)
    setRangeEnd(null)
  }

  function choose(quarter: AvailabilityQuarter, position: number) {
    setFocused(position)
    if (activeMode === 'inspect') return
    if (activeMode === 'edit') {
      commitRange(position, position, !isAvailable(quarter))
    } else if (rangeStart) {
      commitRange(rangeStart.anchor, position, rangeStart.available)
      setActiveMode('edit')
    } else {
      setRangeStart({ anchor: position, available: !isAvailable(quarter) })
      setRangeEnd(position)
    }
  }

  function focusCell(position: number) {
    grid.current?.querySelector<HTMLButtonElement>(`[data-vote-position="${position}"]`)?.focus()
  }

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, position: number) {
    const { key } = event
    if (key === 'Escape' && activeMode === 'range') {
      event.preventDefault()
      setActiveMode('edit')
      return
    }
    const day = Math.floor(position / week.rowCount)
    const row = position % week.rowCount
    const times = week.days[day].slots
    const index = times.findIndex(slot => slot.row === row)
    let next: number | undefined
    switch (key) {
      case 'ArrowUp':
      case 'ArrowDown': {
        const slot = times[index + (key === 'ArrowUp' ? -1 : 1)]
        if (slot) next = day * week.rowCount + slot.row
        break
      }
      case 'ArrowLeft':
      case 'ArrowRight': {
        const direction = key === 'ArrowLeft' ? -1 : 1
        for (let candidate = day + direction; candidate >= 0 && candidate < week.days.length; candidate += direction) {
          const nearest = week.days[candidate].slots.reduce<AvailabilityQuarter | undefined>((closest, slot) =>
            !closest || Math.abs(slot.row - row) < Math.abs(closest.row - row) ? slot : closest, undefined)
          if (!nearest) continue
          next = candidate * week.rowCount + nearest.row
          break
        }
        break
      }
      case 'Home':
        next = day * week.rowCount + times[0].row
        break
      case 'End':
        next = day * week.rowCount + times[times.length - 1].row
        break
      default:
        return
    }
    event.preventDefault()
    if (next !== undefined) focusCell(next)
  }

  function dragPosition(event: PointerEvent<HTMLDivElement>) {
    const day = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>('[data-vote-day]')
    if (!day || !event.currentTarget.contains(day)) return
    const bounds = day.getBoundingClientRect()
    const row = Math.floor((event.clientY - bounds.top) * week.rowCount / bounds.height)
    return Number(day.dataset.voteDay) * week.rowCount + Math.min(Math.max(0, row), week.rowCount - 1)
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (activeMode !== 'edit' || event.pointerType !== 'mouse' || event.button !== 0) return
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-vote-position]')
    const slot = slots.find(candidate => candidate.position === Number(button?.dataset.votePosition))
    if (!slot || !button) return
    event.preventDefault()
    button.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    const next = { pointerId: event.pointerId, anchor: slot.position, end: slot.position, available: !isAvailable(slot.quarter) }
    pointer.current = next
    setDrag(next)
  }

  function moveDrag(event: PointerEvent<HTMLDivElement>) {
    const current = pointer.current
    if (current?.pointerId !== event.pointerId) return
    const end = dragPosition(event)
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
      <div className="availability-week-actions availability-vote-controls">
        {canRespond && (
          <>
            <div className="availability-vote-actions">
              <button type="button" className="forum-button" aria-pressed={activeMode === 'range'}
                onClick={() => setActiveMode(activeMode === 'range' ? 'edit' : 'range')}>
                Select a range
              </button>
              <button type="button" className="forum-button" aria-pressed={activeMode === 'inspect'}
                onClick={() => setActiveMode(activeMode === 'inspect' ? 'edit' : 'inspect')}>View counts</button>
              <span className="availability-vote-key"><span className="availability-personal-mark" aria-hidden="true"><Icon name="check" size={10} /></span> Your availability</span>
            </div>
            <p className="availability-vote-help">
              {activeMode === 'range' ? rangeStart ? 'Choose the other end of the range.' : 'Choose the first time in the range.'
                : activeMode === 'inspect' ? 'Choose a time to see its response counts.'
                  : <>
                    <span className="availability-vote-help-touch">Tap a time to mark or clear it.</span>
                    <span className="availability-vote-help-mouse">Click or drag to mark or clear times.</span>
                    {' '}Use arrow keys to move between times.
                  </>}
            </p>
          </>
        )}
        <p className="availability-vote-detail">
          {inspected
            ? <><strong>{intervalLabel(inspected, zone)}</strong> · {availabilityCountLabel(inspected.counts)}</>
            : !canRespond && 'Choose a time to see its response counts.'}
        </p>
      </div>
      <AvailabilityWeekGrid week={week}>
        <div className="availability-week-days availability-vote-grid" ref={grid} role="group" aria-label="Proposed times"
          onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={finishDrag}
          onPointerCancel={clearDrag} onLostPointerCapture={clearDrag}>
          {week.days.map(({ date, slots: times }, day) => {
            const cells = times.map(quarter => {
              const position = day * week.rowCount + quarter.row
              const available = isAvailable(quarter)
              const inSelection = selection && inRange(position, selection.anchor, selection.end)
              return { quarter, position, available, marked: inSelection ? selection.available : available, clearing: inSelection && !selection.available }
            })
            const ends = new Map<number, string>()
            let start = 0
            cells.forEach(({ quarter, marked }, index) => {
              if (!marked) return
              const previous = cells[index - 1]
              if (!previous?.marked || previous.quarter.end !== quarter.start || previous.quarter.row + 1 !== quarter.row) start = index
              ends.set(start, quarter.end)
            })
            return (
              <div className="availability-week-day" key={date} data-vote-day={day}>
                {cells.map(({ quarter, position, available, marked, clearing }, index) => {
                  const end = ends.get(index)
                  return (
                    <AvailabilityWeekCell key={quarter.start} quarter={quarter} zone={zone}
                      data-vote-position={position} data-marked={marked || undefined} data-clearing={clearing || undefined}
                      tabIndex={position === activePosition ? 0 : -1} aria-pressed={canRespond ? available : undefined}
                      onFocus={() => { setFocused(position); if (rangeStart) setRangeEnd(position) }}
                      onPointerEnter={() => { if (rangeStart) setRangeEnd(position) }}
                      onKeyDown={event => moveFocus(event, position)}
                      onClick={() => choose(quarter, position)}>
                      {end && <span className="availability-vote-run" aria-hidden="true">
                        <Icon name="check" size={11} />
                        <span>{formatTime(quarter.start, zone)}–{formatTime(end, zone)}</span>
                      </span>}
                    </AvailabilityWeekCell>
                  )
                })}
              </div>
            )
          })}
        </div>
      </AvailabilityWeekGrid>
      {canRespond && wholeWindow && (
        <div className="availability-week-actions availability-vote-whole">
          {week.windows.length > 1 && <label>Proposed window
            <select value={wholeWindow.id} onChange={event => setWindowId(event.currentTarget.value)}>
              {week.windows.map(window => <option key={window.id} value={window.id}>{window.label} · {intervalLabel(window, zone)}</option>)}
            </select>
          </label>}
          <div className="availability-vote-actions">
            <button type="button" className="forum-button" onClick={() => commit([wholeWindow], true)}>Whole window available</button>
            <button type="button" className="forum-button" onClick={() => commit([wholeWindow], false)}>Whole window unavailable</button>
          </div>
          <p className="availability-vote-status" role="status">{status}</p>
        </div>
      )}
    </>
  )
}

export function AvailabilityVote({ event, actor, dispatch, zone, week }: Pick<ForumPanelProps, 'event' | 'actor' | 'dispatch' | 'zone'> & {
  week: AvailabilityWeek
}) {
  const pending = useRef<Vote[]>([])
  const [edits, setEdits] = useState<Vote[]>([])
  const [status, setStatus] = useState('')
  const canRespond = Boolean(actor) && event.phase !== 'live'
  const byWindow = new Map(event.availability.filter(vote => vote.personId === actor?.id).map(vote => [vote.windowId, vote.ranges]))
  for (const edit of edits) {
    for (const { windowId, ranges } of edit.edits) {
      byWindow.set(windowId, applyAvailabilityEdit(byWindow.get(windowId) ?? [], { ranges, available: edit.available }))
    }
  }
  const ranges = mergeIntervals([...byWindow.values()].flat())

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
    if (!canRespond) return
    const command = voteFor(ranges, available, event.windows)
    if (!command.edits.length) return
    pending.current.push(command)
    setEdits([...pending.current])
    if (pending.current.length > 1) return
    setStatus('Saving availability…')
    void persist()
  }

  return <WeekVote key={`${week.days[0]?.date}:${zone}`} {...{ week, zone, canRespond, ranges, commit, status }} />
}
