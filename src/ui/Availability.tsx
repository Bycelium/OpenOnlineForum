import { useMemo, useState } from 'react'
import type { Interval, PollWindow } from '../core/model'
import { formatTime } from '../core/time'
import { intervalLabel, intervalsByLocalDay, localDay, offsetLabel } from './availabilityTime'
import { AvailabilityVote } from './AvailabilityVote'
import { Icon } from './Icon'
import type { ForumPanelProps } from './props'
import './availability-calendar.css'

const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const monthFormat = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const dayFormat = new Intl.DateTimeFormat('en-GB', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
})

type DayWindow = { window: PollWindow; slots: Interval[] }

function proposedDates(windows: PollWindow[], zone: string) {
  const dates = new Map<string, DayWindow[]>()
  const sorted = [...windows].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
  for (const window of sorted) {
    for (const [day, slots] of intervalsByLocalDay(window, zone)) {
      const entry = { window, slots }
      const proposals = dates.get(day)
      if (proposals) proposals.push(entry)
      else dates.set(day, [entry])
    }
  }
  return dates
}

function calendarDate(day: string) {
  return new Date(day + 'T00:00:00Z')
}

function monthWeeks(month: string) {
  const first = calendarDate(month + '-01')
  const end = new Date(first)
  end.setUTCMonth(end.getUTCMonth() + 1, 0)
  const offset = (first.getUTCDay() + 6) % 7
  const dayCount = end.getUTCDate()
  return Array.from({ length: Math.ceil((offset + dayCount) / 7) }, (_, week) =>
    weekdays.map((_, index) => {
      const number = week * 7 + index + 1 - offset
      if (number < 1 || number > dayCount) return null
      return { number, date: month + '-' + String(number).padStart(2, '0') }
    }),
  )
}

function windowTimeLabel(interval: Interval, zone: string) {
  const { start, end } = interval
  if (localDay(start, zone) !== localDay(end, zone) || offsetLabel(start, zone) !== offsetLabel(end, zone)) {
    return intervalLabel(interval, zone)
  }
  return `${formatTime(start, zone)}–${formatTime(end, zone)}`
}

function MonthCalendar({ month, previous, next, dates, day, selectDay, goToMonth, saved }: {
  month: string
  previous: string | undefined
  next: string | undefined
  dates: Map<string, DayWindow[]>
  day: string
  selectDay: (date: string) => void
  goToMonth: (month: string | undefined) => void
  saved: Set<string>
}) {
  const savedInMonth = [...dates].some(([date, proposals]) =>
    date.startsWith(month) && proposals.some(({ window }) => saved.has(window.id)),
  )

  return (
    <div className="availability-calendar">
      <div className="availability-calendar-binding" aria-hidden="true" />
      <header className="availability-calendar-heading">
        <button type="button" className="availability-month-button" aria-label="Previous proposed month"
          aria-disabled={!previous} onClick={() => goToMonth(previous)}>
          <span className="availability-month-chevron previous" aria-hidden="true" />
        </button>
        <h2 id="availability-month" aria-live="polite">{monthFormat.format(calendarDate(month + '-01'))}</h2>
        <button type="button" className="availability-month-button" aria-label="Next proposed month"
          aria-disabled={!next} onClick={() => goToMonth(next)}>
          <span className="availability-month-chevron" aria-hidden="true" />
        </button>
      </header>
      <table className="availability-month" aria-labelledby="availability-month">
        <thead>
          <tr>{weekdays.map(weekday => (
            <th key={weekday} scope="col">
              <span aria-hidden="true">{weekday.slice(0, 3)}</span>
              <span className="forum-sr-only">{weekday}</span>
            </th>
          ))}</tr>
        </thead>
        <tbody>
          {monthWeeks(month).map((week, index) => (
            <tr key={index}>
              {week.map((cell, column) => {
                if (!cell) return <td key={column} />
                const { number, date } = cell
                const proposals = dates.get(date)
                if (!proposals) return <td key={column}><span className="availability-calendar-date">{number}</span></td>
                const savedCount = proposals.filter(({ window }) => saved.has(window.id)).length
                const label = `${dayFormat.format(calendarDate(date))}, ${proposals.length} proposed ${proposals.length === 1 ? 'window' : 'windows'}`
                return (
                  <td key={column}>
                    <button type="button" className="availability-calendar-date availability-date-button"
                      aria-label={label + (savedCount ? `, response saved for ${savedCount}` : '')}
                      aria-pressed={date === day} aria-controls="availability-selected-day"
                      onClick={() => selectDay(date)}>
                      {number}
                      {savedCount > 0 && <span className="availability-date-saved" aria-hidden="true"><Icon name="check" size={12} /></span>}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {savedInMonth && <p className="availability-calendar-key"><Icon name="check" size={14} /> Response saved</p>}
    </div>
  )
}

export function Availability({ event, actor, dispatch, zone }: ForumPanelProps) {
  const [selection, setSelection] = useState<{ eventId: string; instant: string }>()
  const dates = useMemo(() => proposedDates(event.windows, zone), [event.windows, zone])
  const days = [...dates.keys()].sort()
  const requestedDay = selection?.eventId === event.id ? localDay(selection.instant, zone) : undefined
  const day = requestedDay && dates.has(requestedDay) ? requestedDay : days[0]
  const months = [...new Set(days.map(date => date.slice(0, 7)))]
  const month = day?.slice(0, 7)
  const monthIndex = months.indexOf(month)
  const votes = new Map(event.availability.filter(vote => vote.personId === actor?.id).map(vote => [vote.windowId, vote]))
  const notice = event.phase === 'live' ? 'Availability is closed.' : !actor ? 'Choose a demo profile to respond.' : null

  function selectDay(date: string) {
    const window = dates.get(date)?.[0]
    if (window) setSelection({ eventId: event.id, instant: window.slots[0].start })
  }

  function goToMonth(target: string | undefined) {
    const date = target && days.find(candidate => candidate.startsWith(target))
    if (date) selectDay(date)
  }

  return (
    <section className="availability-panel" aria-label="Availability">
      {!day ? <p className="forum-empty">No proposed times.</p> : (
        <div className="availability-layout">
          <MonthCalendar month={month} previous={months[monthIndex - 1]} next={months[monthIndex + 1]}
            dates={dates} day={day} selectDay={selectDay} goToMonth={goToMonth} saved={new Set(votes.keys())} />
          <section className="availability-day" id="availability-selected-day" aria-labelledby="availability-day-heading">
            <header className="availability-day-heading">
              <h2 id="availability-day-heading">{dayFormat.format(calendarDate(day))}</h2>
              {notice && <p>{notice}</p>}
            </header>
            {dates.get(day)?.map(({ window, slots }) => (
              <article className="availability-day-window" key={`${event.id}:${window.id}:${actor?.id ?? ''}`}>
                <header className="availability-day-window-heading">
                  <h3>{window.label}</h3>
                  <p>{windowTimeLabel(window, zone)}</p>
                </header>
                <AvailabilityVote window={window} day={day} daySlots={slots} zone={zone} vote={votes.get(window.id)}
                  canRespond={Boolean(actor) && event.phase !== 'live'}
                  save={edit => dispatch({ type: 'vote', windowId: window.id, ...edit })} />
              </article>
            ))}
          </section>
        </div>
      )}
    </section>
  )
}
