import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, KeyboardEvent, MouseEvent, PointerEvent } from 'react'
import type { ForumEvent, Room, Round } from '../view_programme/model'
import type { Interval } from '../time'
import type { Session } from '../open_forum/model'
import type { indexPlannerAvailability } from './check_planner_availability'
import { conferenceTimeZone, formatDate } from '../time'
import { categoryName } from '../shared/category_label'
import { draftChoices, draftProblem, quarterHour, utcDayLength } from './find_draft_item'
import type { DraftItem } from './find_draft_item'
import { Icon } from '../shared/icon'
import { PlannerAvailability } from './view_planner_availability'
import { availabilityCountLabel, availabilityCountsFor, availabilityHeatmapLevel, indexAvailability } from '../share_availability/measure_availability'
import './view_draft_timetable.css'

type DraftTimetableProps = {
  event: ForumEvent
  round: Round
  day: number
  availabilityIndex: ReturnType<typeof indexAvailability>
  plannerAvailability: ReturnType<typeof indexPlannerAvailability>
  plannerCaptionId: string
  selection?: DraftSelection
  focusTime?: number
  locked: boolean
  onEdit: (item: DraftItem, anchor: HTMLElement) => void
  onChange: (item: DraftItem) => void
  onSelect: (selection: DraftSelection) => void
  onProblem: (text: string) => void
}

export type DraftSelection = {
  anchor: HTMLElement
  endAnchor?: HTMLElement
  pointer?: Point
  roomId: string
  start: number
  end?: number
}

type Cell = { quarter: number; column: number }
type Point = { x: number; y: number }
type Operation = { type: 'draw' } | { type: 'move' | 'start' | 'end'; item: DraftItem }
type Gesture = {
  id: number
  anchor: HTMLButtonElement
  origin: Cell
  operation: Operation
  from: Point
  point: Point
  moved: boolean
  frame?: number
}
type Preview = { interval: Interval; item?: DraftItem; column: number; problem: string | null }
type Entry = { item: DraftItem; start: number; end: number }
type Lane = { entry: Entry; column: number }

const quartersPerDay = utcDayLength / quarterHour
const quarters = Array.from({ length: quartersPerDay }, (_, index) => index)
const iso = (time: number) => new Date(time).toISOString()
const clock = (time: number) => iso(time).slice(11, 16)
const intervalAt = (time: number): Interval => ({ start: iso(time), end: iso(time + quarterHour) })
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))
const categoryOf = (item: DraftItem) => 'kind' in item ? item.kind : item.format
const cellKey = ({ quarter, column }: Cell) => `${quarter}:${column}`

function clockRange(start: number, end: number, day: number) {
  if (end === day + utcDayLength) return `${clock(start)}–24:00`
  if (end > day + utcDayLength) return `${clock(start)}–${clock(end)} (+${Math.floor((end - day) / utcDayLength)}d)`
  return `${clock(start)}–${clock(end)}`
}

function dayEntries(round: Round, day: number) {
  const endOfDay = day + utcDayLength
  return [...round.blocks, ...round.slots].flatMap(item => {
    const start = Math.max(day, Date.parse(item.start))
    const end = Math.min(endOfDay, Date.parse(item.end))
    return start < end ? [{ item, start, end }] : []
  }).sort((a, b) => a.start - b.start || a.end - b.end)
}

function overlap(a: Entry, b: Entry) {
  return a.start < b.end && b.start < a.end
}

// Connected overlaps share lanes until the next gap in the column.
function overlapGroups(entries: Entry[]) {
  const groups: { lanes: Lane[]; ends: number[]; end: number }[] = []
  for (const entry of entries) {
    let group = groups.at(-1)
    if (!group || entry.start >= group.end) {
      group = { lanes: [], ends: [], end: entry.end }
      groups.push(group)
    }
    const freeLane = group.ends.findIndex(end => end <= entry.start)
    const column = freeLane === -1 ? group.ends.length : freeLane
    group.ends[column] = entry.end
    group.lanes.push({ entry, column })
    group.end = Math.max(group.end, entry.end)
  }
  return groups
}

function eventPosition(start: number, end: number, day: number, left: number, width: number): CSSProperties {
  const visibleStart = clamp(start, day, day + utcDayLength)
  const visibleEnd = clamp(end, day, day + utcDayLength)
  return {
    '--draft-event-top': `${100 * (visibleStart - day) / utcDayLength}%`,
    '--draft-event-height': `${100 * (visibleEnd - visibleStart) / utcDayLength}%`,
    '--draft-event-left': `${left}%`,
    '--draft-event-width': `${width}%`,
  } as CSSProperties
}

function bookedSessions(event: ForumEvent) {
  const sessions = new Map(event.sessions.map(session => [session.id, session]))
  const bookings = new Map<string, Session[]>()
  for (const booking of event.bookings) {
    const session = sessions.get(booking.sessionId)
    if (!session) continue
    const booked = bookings.get(booking.slotId)
    if (booked) booked.push(session)
    else bookings.set(booking.slotId, [session])
  }
  return bookings
}

function entryName(item: DraftItem, booked: Session[], editable?: DraftItem) {
  if ('title' in item) return item.title
  if (booked.length && item.format !== 'poster') return booked[0].title
  const category = categoryName(item.format)
  return editable || booked.length ? category : `Open ${category.toLowerCase()}`
}

export function DraftTimetable({ event, round, day, availabilityIndex, plannerAvailability, plannerCaptionId, selection, focusTime, locked, onEdit, onChange, onSelect, onProblem }: DraftTimetableProps) {
  const calendarId = useId()
  const scroll = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const gesture = useRef<Gesture>(undefined)
  const gridHoverPoint = useRef<Point>(undefined)
  const ignoreClick = useRef(false)
  const [preview, setPreview] = useState<Preview>()
  const [expanded, setExpanded] = useState<string>()
  const [queriedTime, setQueriedTime] = useState<number>()
  const [hoveredTime, setHoveredTime] = useState<number>()
  const [focusedTime, setFocusedTime] = useState<number>()
  const [hoveredGridQuarter, setHoveredGridQuarter] = useState<number>()
  const [focusedGridQuarter, setFocusedGridQuarter] = useState<number>()
  const [axisQuarter, setAxisQuarter] = useState<number>()
  const availability = useMemo(() => quarters.map(quarter => {
    const counts = availabilityCountsFor(availabilityIndex, intervalAt(day + quarter * quarterHour))
    return { ...availabilityHeatmapLevel(counts), label: availabilityCountLabel(counts) }
  }), [availabilityIndex, day])
  const dayCounts = useMemo(() => plannerAvailability.forPeriod(day, day + utcDayLength), [plannerAvailability, day])
  const date = formatDate(iso(day), conferenceTimeZone)
  const entries = dayEntries(round, day)
  const blocks = entries.filter(({ item }) => 'kind' in item)
  const slots = entries.filter(({ item }) => 'roomId' in item)
  const missingRooms = [...new Set(slots.flatMap(({ item }) => 'roomId' in item && !event.rooms.some(room => room.id === item.roomId)
    ? [item.roomId] : []))]
  const rooms: Pick<Room, 'id' | 'name' | 'formats'>[] = [
    ...event.rooms,
    ...missingRooms.map(id => ({ id, name: 'Unknown room', formats: [] })),
  ]
  if (!rooms.length) rooms.push({ id: '', name: 'Programme', formats: [] })
  const roomWidth = 100 / rooms.length
  const drafts = new Map<string, DraftItem>([...event.draft.blocks, ...event.draft.slots].map(item => [item.id, item]))
  const publishedClosing = event.published.blocks.find(block => block.kind === 'closing')
  const draftClosing = event.draft.blocks.find(block => block.kind === 'closing')
  if (publishedClosing && draftClosing) drafts.set(publishedClosing.id, draftClosing)
  const bookings = bookedSessions(event)
  const preferredTime = focusTime !== undefined && focusTime >= day && focusTime < day + utcDayLength ? focusTime : undefined
  const openingQuarter = Math.floor(((preferredTime ?? entries[0]?.start ?? day + utcDayLength / 2) - day) / quarterHour)
  const defaultCell = { quarter: openingQuarter, column: 0 }
  const [focused, setFocused] = useState<Cell>()
  const currentCell = focused && focused.column < rooms.length ? focused : defaultCell
  const initialQuarter = useRef(openingQuarter)

  useLayoutEffect(() => {
    const viewport = scroll.current
    const grid = body.current
    if (!viewport || !grid) return
    const rowHeight = grid.offsetHeight / quartersPerDay
    const quarter = preferredTime === undefined ? initialQuarter.current : Math.floor((preferredTime - day) / quarterHour)
    viewport.scrollTop = Math.max(0, (quarter - 3) * rowHeight)
    if (preferredTime !== undefined) setFocused(undefined)
  }, [day, preferredTime])

  useLayoutEffect(() => () => {
    if (gesture.current?.frame !== undefined) cancelAnimationFrame(gesture.current.frame)
  }, [])

  function cellAt({ x, y }: Point): Cell | undefined {
    const rect = body.current?.getBoundingClientRect()
    if (!rect?.width || !rect.height) return
    return {
      quarter: clamp(Math.floor((y - rect.top) / rect.height * quartersPerDay), 0, quartersPerDay - 1),
      column: clamp(Math.floor((x - rect.left) / rect.width * rooms.length), 0, rooms.length - 1),
    }
  }

  function movedItem(active: Gesture & { operation: Exclude<Operation, { type: 'draw' }> }, cell: Cell) {
    const { operation, origin } = active
    const { item } = operation
    const delta = (cell.quarter - origin.quarter) * quarterHour
    const start = Date.parse(item.start)
    const end = Date.parse(item.end)
    if (operation.type === 'start') return { ...item, start: iso(Math.min(end - quarterHour, start + delta)) }
    if (operation.type === 'end') return { ...item, end: iso(Math.max(start + quarterHour, end + delta)) }
    const moved = { ...item, start: iso(start + delta), end: iso(end + delta) }
    return 'roomId' in moved ? { ...moved, roomId: rooms[cell.column].id } : moved
  }

  function evaluate(active: Gesture, cell: Cell, point: Point): Preview {
    const rect = scroll.current?.getBoundingClientRect()
    const header = scroll.current?.querySelector('.draft-calendar-zone')?.getBoundingClientRect()
    const outside = rect && (point.x < (header?.right ?? rect.left) || point.x >= rect.right || point.y < (header?.bottom ?? rect.top) || point.y >= rect.bottom)
    const dropProblem = outside ? 'Drop inside the calendar.' : null
    if (active.operation.type === 'draw') {
      const first = Math.min(active.origin.quarter, cell.quarter)
      const last = Math.max(active.origin.quarter, cell.quarter)
      const start = day + first * quarterHour
      const end = day + (last + 1) * quarterHour
      const column = active.origin.column
      const choices = draftChoices(event, rooms[column].id, start, end)
      const problem = dropProblem ?? (choices.slots.length || choices.blocks.length ? null : 'Choose a free range or another room.')
      return { interval: { start: iso(start), end: iso(end) }, column, problem }
    }
    const item = movedItem({ ...active, operation: active.operation }, cell)
    const column = 'roomId' in item ? rooms.findIndex(room => room.id === item.roomId) : -1
    return { interval: item, item, column, problem: dropProblem ?? draftProblem(event, item) }
  }

  function updatePreview(active: Gesture) {
    const cell = cellAt(active.point)
    if (cell) setPreview(evaluate(active, cell, active.point))
  }

  function scrollDuringGesture(active: Gesture) {
    const viewport = scroll.current
    if (!viewport || gesture.current !== active) return
    const rect = viewport.getBoundingClientRect()
    const header = viewport.querySelector('.draft-calendar-zone')?.getBoundingClientRect()
    const { x, y } = active.point
    const edge = 24
    const step = 10
    const left = header?.right ?? rect.left
    const top = header?.bottom ?? rect.top
    if (x >= left && x < rect.right && y >= top && y < rect.bottom) {
      const previousLeft = viewport.scrollLeft
      const previousTop = viewport.scrollTop
      if (active.operation.type === 'move') {
        if (x < left + edge) viewport.scrollLeft -= step
        else if (x > rect.right - edge) viewport.scrollLeft += step
      }
      if (y < top + edge) viewport.scrollTop -= step
      else if (y > rect.bottom - edge) viewport.scrollTop += step
      if (viewport.scrollLeft !== previousLeft || viewport.scrollTop !== previousTop) updatePreview(active)
    }
    active.frame = requestAnimationFrame(() => scrollDuringGesture(active))
  }

  function begin(pointer: PointerEvent<HTMLButtonElement>, operation: Operation, home?: Cell) {
    if (locked || pointer.pointerType === 'touch' || !pointer.isPrimary || pointer.button !== 0) return
    ignoreClick.current = false
    const point = { x: pointer.clientX, y: pointer.clientY }
    const origin = home ?? cellAt(point)
    if (!origin) return
    pointer.currentTarget.setPointerCapture(pointer.pointerId)
    gesture.current = { id: pointer.pointerId, anchor: pointer.currentTarget, origin, operation, from: point, point, moved: false }
  }

  function refreshGridHover() {
    const point = gridHoverPoint.current
    if (!point || locked || gesture.current) return
    const target = document.elementFromPoint(point.x, point.y)
    setHoveredGridQuarter(body.current?.contains(target) ? cellAt(point)?.quarter : undefined)
  }

  function move(pointer: PointerEvent<HTMLDivElement>) {
    const active = gesture.current
    if (!active || active.id !== pointer.pointerId) return
    active.point = { x: pointer.clientX, y: pointer.clientY }
    if (!active.moved) {
      if (Math.hypot(active.point.x - active.from.x, active.point.y - active.from.y) < 5) return
      active.moved = true
      active.frame = requestAnimationFrame(() => scrollDuringGesture(active))
    }
    updatePreview(active)
  }

  function clearGesture() {
    const active = gesture.current
    if (!active) return
    gesture.current = undefined
    if (active.frame !== undefined) cancelAnimationFrame(active.frame)
    if (active.anchor.hasPointerCapture(active.id)) active.anchor.releasePointerCapture(active.id)
    setPreview(undefined)
  }

  function cancel(pointer?: PointerEvent<HTMLDivElement>) {
    if (!gesture.current || (pointer && pointer.pointerId !== gesture.current.id)) return
    ignoreClick.current = true
    clearGesture()
  }

  function finish(pointer: PointerEvent<HTMLDivElement>) {
    const active = gesture.current
    if (!active || active.id !== pointer.pointerId) return
    clearGesture()
    if (!active.moved || locked) return
    ignoreClick.current = true
    const point = { x: pointer.clientX, y: pointer.clientY }
    const cell = cellAt(point)
    if (!cell) return
    const { item, interval, column, problem } = evaluate(active, cell, point)
    if (item && active.operation.type !== 'draw') {
      const original = active.operation.item
      if (Date.parse(original.start) === Date.parse(item.start) && Date.parse(original.end) === Date.parse(item.end) &&
        ('roomId' in original ? 'roomId' in item && original.roomId === item.roomId : true)) return
    }
    if (problem) onProblem(problem)
    else if (item) onChange(item)
    else {
      const endpoint = cellKey({ quarter: cell.quarter, column })
      const endAnchor = body.current?.querySelector<HTMLElement>(`[data-draft-cell="${endpoint}"]`) ?? undefined
      onSelect({ anchor: active.anchor, endAnchor, pointer: point, roomId: rooms[column].id,
        start: Date.parse(interval.start), end: Date.parse(interval.end) })
    }
  }

  function stopStaleClick(click: MouseEvent<HTMLDivElement>) {
    if (click.detail === 0 || !ignoreClick.current) return
    ignoreClick.current = false
    click.preventDefault()
    click.stopPropagation()
  }

  function navigateCell(keyboard: KeyboardEvent<HTMLButtonElement>, cell: Cell) {
    let { quarter, column } = cell
    switch (keyboard.key) {
      case 'ArrowUp': quarter -= 1; break
      case 'ArrowDown': quarter += 1; break
      case 'ArrowLeft': column -= 1; break
      case 'ArrowRight': column += 1; break
      case 'Home': quarter = 0; break
      case 'End': quarter = quartersPerDay - 1; break
      default: return
    }
    keyboard.preventDefault()
    const target = cellKey({ quarter: clamp(quarter, 0, quartersPerDay - 1), column: clamp(column, 0, rooms.length - 1) })
    body.current?.querySelector<HTMLButtonElement>(`[data-draft-cell="${target}"]`)?.focus()
  }

  function navigateTime(keyboard: KeyboardEvent<HTMLButtonElement>, quarter: number) {
    const change = { ArrowUp: quarter - 1, ArrowDown: quarter + 1, Home: 0, End: quartersPerDay - 1 }
    if (!(keyboard.key in change)) return
    keyboard.preventDefault()
    const target = clamp(change[keyboard.key as keyof typeof change], 0, quartersPerDay - 1)
    scroll.current?.querySelector<HTMLButtonElement>(`[data-time-quarter="${target}"]`)?.focus()
  }

  function renderEntry(entry: Entry, left: number, width: number) {
    const { item, start, end } = entry
    const draft = drafts.get(item.id)
    const booked = bookings.get(item.id) ?? []
    const category = categoryOf(item)
    const title = entryName(item, booked, draft)
    const timing = clockRange(start, end, day)
    const continued = Date.parse(item.start) < day
    const room = 'roomId' in item ? rooms.find(room => room.id === item.roomId)?.name : 'All rooms'
    const remaining = 'format' in item && item.format === 'poster' ? Math.max(0, item.capacity - booked.length) : undefined
    const places = remaining === undefined ? undefined : `${remaining} poster ${remaining === 1 ? 'place' : 'places'}${draft ? '' : ' open'}`
    const summary = [title, timing + ' UTC', room, continued ? 'Continued' : undefined, draft ? undefined : 'Published', places, ...booked.filter(session => session.title !== title).map(session => session.title)].filter(Boolean).join(', ')
    const style = eventPosition(start, end, day, left, width)
    const copy = <>
      <span className="draft-event-title">{continued && <span aria-hidden="true">↳ </span>}{title}</span>
      <span className="draft-event-time">{timing}</span>
      {booked.filter(session => session.title !== title).map(session => <span key={session.id} className="draft-booked-title">{session.title}</span>)}
      {(!draft || remaining !== undefined) && <span className="draft-event-indicators" aria-hidden="true">
        {remaining !== undefined && <span className="draft-event-count">{remaining}<Icon name="plus" size={10} /></span>}
        {!draft && <Icon name="lock" size={12} />}
      </span>}
    </>
    const key = `${'kind' in item ? 'block' : 'slot'}-${item.id}`
    const detailsId = `${calendarId}-${key}`
    const operation = gesture.current?.operation
    const moving = preview && operation && operation.type !== 'draw' && operation.item.id === draft?.id

    return <div key={key} className="draft-calendar-event" style={style} data-category={category} data-short={end - start <= quarterHour || undefined}
      data-event-id={item.id} data-published={!draft || undefined} data-dragging={moving || undefined} data-expanded={expanded === key || undefined}
      data-indicators={Number(!draft) + Number(remaining !== undefined)}>
      {draft ? <button type="button" className="draft-event-content" aria-label={`Edit ${summary}`} aria-haspopup="dialog" title={summary} disabled={locked}
        onClick={click => onEdit(draft, click.currentTarget)}
        onPointerDown={pointer => {
          const edge = pointer.target instanceof HTMLElement ? pointer.target.dataset.resize : undefined
          begin(pointer, { type: edge === 'start' || edge === 'end' ? edge : 'move', item: draft })
        }}>
        {copy}
        {!continued && <span className="draft-event-edge" data-resize="start" aria-hidden="true" />}
        {Date.parse(item.end) <= day + utcDayLength && <span className="draft-event-edge" data-resize="end" aria-hidden="true" />}
      </button> : !draft && booked.length > 0 ? <button type="button" className="draft-event-content draft-event-readonly" aria-label={summary}
        aria-expanded={expanded === key} aria-controls={expanded === key ? detailsId : undefined} title={summary} onClick={() => setExpanded(expanded === key ? undefined : key)}>
        {copy}
      </button> : <div className="draft-event-content" title={summary}>{copy}</div>}
      {expanded === key && booked.length > 0 && <div className="draft-event-details" id={detailsId}>
        <strong>{categoryName(category)} · {timing} UTC</strong>
        {booked.map(session => <span key={session.id}>{session.title}</span>)}
        {places && <span>{places}</span>}
      </div>}
    </div>
  }

  const blockGroups = overlapGroups(blocks)
  const conflictingBlocks = new Set(blockGroups.filter(group => group.lanes.some(({ entry }) => slots.some(slot => overlap(entry, slot))))
    .flatMap(group => group.lanes.map(({ entry }) => entry)))
  const leadingShare = .48
  const highlighted = selection && selection.start >= day && selection.start < day + utcDayLength ? selection : undefined
  const selectedColumn = highlighted ? rooms.findIndex(room => room.id === highlighted.roomId) : -1
  const previewTiming = preview && clockRange(Date.parse(preview.interval.start), Date.parse(preview.interval.end), day)
  const previewLabel = preview?.item ? entryName(preview.item, [], preview.item) : undefined
  const timeQuarter = hoveredTime ?? focusedTime ?? queriedTime
  const previewCounts = preview && availabilityCountsFor(availabilityIndex, preview.interval)
  const hintText = timeQuarter === undefined ? undefined : availability[timeQuarter].label
  const plannerQuarter = hoveredTime ?? hoveredGridQuarter ?? focusedTime ?? focusedGridQuarter ?? queriedTime
  const plannerStart = preview ? Date.parse(preview.interval.start) : highlighted?.start ??
    (plannerQuarter === undefined ? undefined : day + plannerQuarter * quarterHour)
  const plannerEnd = preview ? Date.parse(preview.interval.end) : highlighted?.end
  const plannerPeriod = plannerStart === undefined ? 'Day total' : plannerEnd !== undefined
    ? `${clockRange(plannerStart, plannerEnd, day)} UTC`
    : `${clock(plannerStart)} UTC · usual durations`
  const plannerCounts = plannerStart === undefined ? dayCounts : plannerAvailability.forSlot(plannerStart, plannerEnd)

  return <div className="draft-timetable">
    <PlannerAvailability counts={plannerCounts} waiting={plannerAvailability.waiting} period={plannerPeriod} describedBy={plannerCaptionId} />
    <div className="draft-calendar-viewport">
      <span id={`${calendarId}-instructions`} className="forum-sr-only">Use the arrow keys to move between times and rooms. Press Enter to choose an item type or edit. Time buttons show participant availability.</span>
      <div ref={scroll} className="draft-calendar-scroll" role="region" aria-label={`${date} draft calendar, UTC`}
        aria-describedby={locked ? undefined : `${calendarId}-instructions`}
        onPointerMove={move} onPointerUp={finish} onPointerCancel={cancel} onLostPointerCapture={cancel}
        onScroll={refreshGridHover}
        onClickCapture={stopStaleClick} onPointerDownCapture={pointer => {
          ignoreClick.current = false
          if (queriedTime !== undefined && pointer.target instanceof Element && !pointer.target.closest('[data-time-quarter]')) setQueriedTime(undefined)
          if (expanded && pointer.target instanceof Element && !pointer.target.closest('[data-expanded]')) setExpanded(undefined)
        }}
        onKeyDown={keyboard => {
          if (keyboard.key !== 'Escape') return
          if (gesture.current) { keyboard.stopPropagation(); cancel() }
          else if (queriedTime !== undefined) { keyboard.stopPropagation(); setQueriedTime(undefined) }
          else if (expanded) { keyboard.stopPropagation(); setExpanded(undefined) }
        }}
        data-dragging={preview !== undefined || undefined}>
        <div className="draft-calendar-sheet" style={{ '--draft-room-count': rooms.length } as CSSProperties}>
          <div className="draft-calendar-zone">UTC</div>
          {rooms.map((room, column) => <div key={room.id} className="draft-calendar-room-heading" style={{ gridColumn: column + 2 }}>
            {room.name}
          </div>)}
          <div className="draft-calendar-axis" role="group" aria-label="Availability by time" onPointerLeave={() => setHoveredTime(undefined)}>
            {quarters.map(quarter => {
              const time = clock(day + quarter * quarterHour)
              const { answered, intensity, label } = availability[quarter]
              return <button key={quarter} type="button" className="draft-time availability-aggregate" data-time-quarter={quarter}
                data-hour={quarter % 4 === 0 || undefined} data-availability-intensity={intensity} data-availability-answered={answered}
                data-target={preferredTime === day + quarter * quarterHour || undefined}
                tabIndex={quarter === (axisQuarter ?? openingQuarter) ? 0 : -1} aria-label={`${time} UTC, ${label}`}
                aria-pressed={queriedTime === quarter} onPointerEnter={pointer => { if (pointer.pointerType !== 'touch') setHoveredTime(quarter) }}
                onFocus={focus => {
                  setAxisQuarter(quarter)
                  if (focus.currentTarget.matches(':focus-visible')) setFocusedTime(quarter)
                }} onBlur={() => setFocusedTime(undefined)} onKeyDown={keyboard => navigateTime(keyboard, quarter)}
                onClick={() => setQueriedTime(current => current === quarter ? undefined : quarter)}>
                {(quarter % 4 === 0 || timeQuarter === quarter) && time}
              </button>
            })}
          </div>
          <div ref={body} className="draft-calendar-body" onPointerMove={pointer => {
            if (pointer.pointerType === 'touch') return
            const point = { x: pointer.clientX, y: pointer.clientY }
            gridHoverPoint.current = point
            if (!locked && !gesture.current) setHoveredGridQuarter(cellAt(point)?.quarter)
          }} onPointerLeave={() => {
            gridHoverPoint.current = undefined
            setHoveredGridQuarter(undefined)
          }}>
            {rooms.map((room, column) => <div key={room.id} className="draft-calendar-room" style={{ gridColumn: column + 1 }}>
              {quarters.map(quarter => {
                const cell = { quarter, column }
                const key = cellKey(cell)
                const time = day + quarter * quarterHour
                const occupied = blocks.find(entry => entry.start <= time && entry.end > time) ??
                  slots.find(entry => entry.start <= time && entry.end > time && 'roomId' in entry.item && entry.item.roomId === room.id)
                const occupiedDraft = occupied && drafts.get(occupied.item.id)
                const { answered, intensity } = availability[quarter]
                const label = `Add programme item at ${clock(time)} UTC, ${room.name}`
                const occupiedLabel = occupied && `${entryName(occupied.item, bookings.get(occupied.item.id) ?? [], occupiedDraft)}, ${clock(time)} UTC, ${room.name}`
                return <button key={key} type="button" className="draft-calendar-cell availability-aggregate" data-draft-cell={key} data-clock={occupied ? undefined : clock(time)}
                  data-hour={quarter % 4 === 0 || undefined}
                  data-availability-intensity={intensity} data-availability-answered={answered}
                  tabIndex={key === cellKey(currentCell) ? 0 : -1}
                  aria-label={occupiedLabel ? `${occupiedDraft ? 'Edit' : 'Published'} ${occupiedLabel}` : label}
                  aria-haspopup={!occupied || occupiedDraft ? 'dialog' : undefined}
                  aria-disabled={Boolean(occupied && !occupiedDraft) || undefined} disabled={locked}
                  onFocus={focus => {
                    setFocused(cell)
                    if (focus.currentTarget.matches(':focus-visible')) setFocusedGridQuarter(quarter)
                  }} onBlur={() => setFocusedGridQuarter(undefined)} onKeyDown={keyboard => navigateCell(keyboard, cell)}
                  onPointerDown={pointer => { if (!occupied) begin(pointer, { type: 'draw' }, cell) }}
                  onClick={click => {
                    if (!occupied) onSelect({ anchor: click.currentTarget, roomId: room.id, start: time,
                      pointer: click.detail ? { x: click.clientX, y: click.clientY } : undefined })
                    else if (occupied && occupiedDraft) {
                      const anchor = body.current?.querySelector<HTMLElement>(`[data-event-id="${CSS.escape(occupied.item.id)}"] button`)
                      if (anchor) onEdit(occupiedDraft, anchor)
                    }
                  }} />
              })}
            </div>)}
            {blocks.filter(entry => conflictingBlocks.has(entry)).map(({ item, start, end }) => <span key={`shade-${item.id}`} className="draft-calendar-block-shade"
              data-category={categoryOf(item)} style={eventPosition(start, end, day, 0, 100)} aria-hidden="true" />)}
            {blockGroups.flatMap(group => {
              const width = (conflictingBlocks.has(group.lanes[0].entry) ? roomWidth * leadingShare : 100) / group.ends.length
              return group.lanes.map(({ entry, column }) => renderEntry(entry, width * column, width))
            })}
            {rooms.flatMap((room, index) => overlapGroups(slots.filter(({ item }) => 'roomId' in item && item.roomId === room.id)).flatMap(group => {
              const split = index === 0 && group.lanes.some(({ entry }) => blocks.some(block => overlap(block, entry)))
              const start = roomWidth * (index + (split ? leadingShare : 0))
              const width = roomWidth * (split ? 1 - leadingShare : 1) / group.ends.length
              return group.lanes.map(({ entry, column }) => renderEntry(entry, start + width * column, width))
            }))}
            {highlighted && selectedColumn >= 0 && <div className="draft-calendar-preview" aria-hidden="true"
              style={eventPosition(highlighted.start, highlighted.end ?? highlighted.start + quarterHour, day, selectedColumn * roomWidth, roomWidth)} />}
            {preview && <div className="draft-calendar-preview" data-invalid={Boolean(preview.problem) || undefined}
              data-category={preview.item && categoryOf(preview.item)} aria-hidden="true"
              style={eventPosition(Date.parse(preview.interval.start), Date.parse(preview.interval.end), day, Math.max(0, preview.column) * roomWidth, preview.column < 0 ? 100 : roomWidth)}>
              {previewLabel && <strong>{previewLabel}</strong>}<span>{previewTiming}</span>
            </div>}
          </div>
        </div>
      </div>
      <div className="draft-calendar-feedback" role="status" data-invalid={Boolean(preview?.problem) || undefined}>
        {preview && previewCounts ? <>
          <strong>{previewTiming} UTC · {preview.column >= 0 ? rooms[preview.column].name : 'All rooms'}</strong>
          <span>{availabilityCountLabel(previewCounts)}</span>
          {preview.problem && <span>{preview.problem}</span>}
        </> : hintText && timeQuarter !== undefined ? <>
          <strong>{clock(day + timeQuarter * quarterHour)} UTC</strong>
          <span>{hintText}</span>
        </> : null}
      </div>
    </div>
  </div>
}
