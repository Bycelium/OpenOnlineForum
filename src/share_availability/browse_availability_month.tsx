import { useMemo, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import type { indexAvailability, indexCalendar } from './calendar'
import {
  adjacentMonth, availabilityMonth, bestWeekAvailability, calendarDate, heatmapIntensity,
  intervalLabel, localDay, monthStart, personalDayStatus, summarizeAvailability,
} from './measure_availability'
import type { AvailabilityDay, BestAvailability } from './measure_availability'
import { Icon } from '../shared/icon'
import './view_availability_heatmap.css'

const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const weekdayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' })
const dayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
const weekFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })

type SummaryDay = ReturnType<typeof summarizeAvailability>[number]
type PersonalStatus = ReturnType<typeof personalDayStatus>

const personalStatus = {
  available: { name: 'Available', icon: '✓' },
  partial: { name: 'Some hours available', icon: '◐' },
  maybe: { name: 'Maybe', icon: '?' },
  unavailable: { name: 'Not available', icon: '×' },
  unknown: { name: 'Unanswered', icon: '' },
} satisfies Record<PersonalStatus, { name: string; icon: string }>

export interface AvailabilitySelection {
  kind: 'day' | 'week'
  date: string
  days: AvailabilityDay[]
  best?: BestAvailability
}

export function availabilitySelectionLabel({ kind, days }: AvailabilitySelection) {
  const first = calendarDate(days[0].date)
  return kind === 'day' ? dayFormat.format(first) : weekFormat.formatRange(first, calendarDate(days.at(-1)!.date))
}

function AvailabilitySelectionSummary({ selection, zone, total }: {
  selection: AvailabilitySelection
  zone: string
  total: number
}) {
  const { kind, best } = selection
  const title = availabilitySelectionLabel(selection)
  const counts = best?.counts
  return (
    <div className="availability-selection-summary" aria-live="polite">
      <h3>{title}</h3>
      {best ? (
        <>
          <p><strong>{best.counts.full ? 'Best hour' : 'No confirmed hour'}</strong> · {kind === 'day' ? intervalLabel(best, zone).replace(/^[^,]+, /, '') : intervalLabel(best, zone)}</p>
          <ul aria-label="Availability breakdown">
            <li><strong>{counts?.full}</strong> Confirmed</li>
            <li><strong>{counts?.partial}</strong> Partly available</li>
            <li><strong>{counts?.maybe}</strong> Maybe</li>
            <li><strong>{counts?.unavailable}</strong> Unavailable</li>
            <li><strong>{counts?.unknown}</strong> Unknown</li>
          </ul>
        </>
      ) : <p>{total ? `No responses · ${total} unknown` : 'No participants yet'}</p>}
    </div>
  )
}

function focusDay(event: KeyboardEvent<HTMLButtonElement>) {
  const button = event.currentTarget
  const grid = button.closest('.availability-month-grid')
  const buttons = [...(grid?.querySelectorAll<HTMLButtonElement>('.availability-date') ?? [])]
  const index = buttons.indexOf(button)
  const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }
  if (!(event.key in step)) return
  const next = buttons[index + step[event.key]]
  if (next) {
    event.preventDefault()
    next.focus()
  }
}

export function AvailabilityMonthCalendar({ zone, index, personal, initialDate, scheduledDates, compact, children }: {
  zone: string
  index: ReturnType<typeof indexAvailability>
  personal?: ReturnType<typeof indexCalendar>
  initialDate?: string
  scheduledDates?: string[]
  compact?: boolean
  children: (selection: AvailabilitySelection, summary: ReactNode) => ReactNode
}) {
  const today = localDay(new Date().toISOString(), zone)
  const [page, setPage] = useState<string | null>(() => initialDate && monthStart(initialDate) !== monthStart(today) ? monthStart(initialDate) : null)
  const [selection, setSelection] = useState<Pick<AvailabilitySelection, 'kind' | 'date'>>()
  const days = useMemo(() => availabilityMonth(today, page, zone), [today, page, zone])
  const summaries = useMemo(() => summarizeAvailability(days, index), [days, index])
  const scheduled = useMemo(() => new Set(scheduledDates), [scheduledDates])
  const states = useMemo(() => personal && new Map(days.map(day => [day.date, personalDayStatus(day, personal)])), [days, personal])
  const first = calendarDate(days[0].date)
  const last = calendarDate(days.at(-1)!.date)
  const title = page ? monthFormat.format(first) : monthFormat.formatRange(first, last)
  const total = index.calendars.length + index.unrecorded
  const selectedIndex = selection ? days.findIndex(day => day.date === selection.date) : -1
  const selectedDays = useMemo(() => selection && selectedIndex >= 0
    ? summaries.slice(selectedIndex, selectedIndex + (selection.kind === 'week' ? 7 : 1))
    : [], [selection, selectedIndex, summaries])
  const best = useMemo(() => selection?.kind === 'week' ? bestWeekAvailability(selectedDays, index) : selectedDays[0]?.best,
    [selection, selectedDays, index])
  const selected = selection && selectedDays.length ? { ...selection, days: selectedDays, best } : undefined

  function changePage(next: string | null) {
    setPage(next)
    setSelection(undefined)
  }

  function select(kind: AvailabilitySelection['kind'], day: SummaryDay) {
    setSelection(current => current?.date === day.date && current.kind === kind ? undefined : { kind, date: day.date })
  }

  return (
    <div className="availability-month" data-compact={compact || undefined}>
      <header className="availability-month-heading">
        <h3 aria-live="polite">{title}</h3>
        <div className="availability-month-navigation" role="group" aria-label="Calendar navigation">
          {page && <button type="button" className="forum-button" onClick={() => changePage(null)}>Today</button>}
          <button type="button" className="availability-arrow" aria-label="Previous month"
            onClick={() => changePage(page ? adjacentMonth(page, -1) : monthStart(today))}><span aria-hidden="true">‹</span></button>
          <button type="button" className="availability-arrow" aria-label="Next month"
            onClick={() => changePage(adjacentMonth(page ?? today, 1))}><span aria-hidden="true">›</span></button>
        </div>
      </header>
      <div className="availability-month-grid" role="group" aria-label="Availability dates">
        <span />
        {days.slice(0, 7).map(day => <span key={day.date} className="availability-weekday">{weekdayFormat.format(calendarDate(day.date))}</span>)}
        {summaries.map((day, i) => {
          const state = states?.get(day.date)
          const mark = state && personalStatus[state]
          const date = calendarDate(day.date)
          const daySelected = selection?.kind === 'day' && day.date === selection.date
          const weekSelected = selection?.kind === 'week' && selectedDays.some(selected => selected.date === day.date)
          const weekEnd = summaries[Math.min(i + 6, summaries.length - 1)].date
          const markedSchedule = scheduled.has(day.date)
          const description = day.answered ? `${day.full} confirmed together for an hour` : 'No responses'
          const dateTitle = [dayFormat.format(date), description, markedSchedule && 'Programme scheduled', mark && `My answer: ${mark.name}`].filter(Boolean).join('. ')
          return (
            <div className="availability-month-date" key={day.date}>
              {i % 7 === 0 && (
                <button type="button" className="availability-week-choice"
                  aria-label={`Week of ${dayFormat.format(date)} to ${dayFormat.format(calendarDate(weekEnd))}`}
                  title="Select this week" aria-pressed={selection?.kind === 'week' && selection.date === day.date}
                  onClick={() => select('week', day)}><Icon name="calendar" size={15} /></button>
              )}
              <button type="button" className="availability-date availability-aggregate"
                data-availability-intensity={heatmapIntensity(day.full, total)} data-availability-answered={day.answered}
                data-today={day.date === today || undefined} data-week-selected={weekSelected || undefined}
                data-week-start={weekSelected && i % 7 === 0 || undefined} data-week-end={weekSelected && (i % 7 === 6 || i === summaries.length - 1) || undefined}
                data-outside-month={page && monthStart(day.date) !== page || undefined}
                aria-label={dateTitle} title={dateTitle} aria-pressed={daySelected} aria-current={day.date === today ? 'date' : undefined}
                onKeyDown={focusDay} onClick={() => select('day', day)}>
                <span className="availability-date-top">
                  <time dateTime={day.date}>{date.getUTCDate()}</time>
                  {mark?.icon && <span className="availability-day-mark" data-status={state} aria-hidden="true">{mark.icon}</span>}
                </span>
                <span className="availability-date-count" aria-hidden="true">{day.answered && <Icon name="users" size={12} />}{day.answered ? day.full : '–'}</span>
                {markedSchedule && <span className="availability-scheduled" aria-hidden="true" />}
              </button>
            </div>
          )
        })}
      </div>
      <p className="availability-month-key">People free together for one hour <span aria-hidden="true">·</span> <span>– No responses</span></p>
      {selected && (
        <div className="availability-selection">
          {children(selected, <AvailabilitySelectionSummary selection={selected} zone={zone} total={total} />)}
        </div>
      )}
    </div>
  )
}
