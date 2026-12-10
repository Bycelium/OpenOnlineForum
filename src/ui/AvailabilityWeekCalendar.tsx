import { useLayoutEffect, useRef } from 'react'
import type { ButtonHTMLAttributes, CSSProperties, KeyboardEvent, ReactNode } from 'react'
import { conferenceTimeZone } from '../core/time'
import type { AvailabilityQuarter, AvailabilityWeek } from './availabilityTime'
import './availability-calendar.css'

const weekFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const weekdayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' })
const dayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
const calendarDate = (date: string) => new Date(`${date}T00:00:00Z`)

export function AvailabilityWeekHeading({ week, previous, next, onChange, dateControl }: {
  week: AvailabilityWeek
  previous?: string
  next?: string
  onChange: (date: string) => void
  dateControl?: ReactNode
}) {
  const label = dateControl ? 'week' : 'proposed week'
  return (
    <header className="availability-calendar-heading">
      <h2 aria-live="polite">{weekFormat.formatRange(calendarDate(week.days[0].date), calendarDate(week.days[6].date))}</h2>
      <div className="availability-week-navigation" aria-label="Calendar navigation" role="group">
        <div className="availability-week-arrows">
          <button type="button" className="availability-week-button" aria-label={`Previous ${label}`}
            aria-disabled={!previous} onClick={() => { if (previous) onChange(previous) }}>
            <span className="availability-week-chevron previous" aria-hidden="true" />
          </button>
          <button type="button" className="availability-week-button" aria-label={`Next ${label}`}
            aria-disabled={!next} onClick={() => { if (next) onChange(next) }}>
            <span className="availability-week-chevron" aria-hidden="true" />
          </button>
        </div>
        {dateControl}
      </div>
    </header>
  )
}

export function AvailabilityWeekGrid({ week, children, initialDay, initialRow = 0 }: {
  week: AvailabilityWeek
  children: ReactNode
  initialDay?: number
  initialRow?: number
}) {
  const scroll = useRef<HTMLDivElement>(null)
  const firstDate = week.days[0].date
  const firstDay = initialDay ?? week.days.findIndex(day => day.slots.length > 0)
  const { rowCount, zone } = week

  useLayoutEffect(() => {
    const container = scroll.current
    const header = container?.querySelectorAll<HTMLElement>('.availability-week-date')[firstDay]
    const gutter = container?.querySelector<HTMLElement>('.availability-week-gutter-heading')
    const axis = container?.querySelector<HTMLElement>('.availability-week-axis')
    if (!container || !header || !gutter || !axis) return
    container.scrollLeft = header.offsetLeft - gutter.offsetWidth
    container.scrollTop = initialRow * axis.offsetHeight / rowCount
  }, [firstDate, firstDay, initialRow, rowCount, zone])

  return (
    <div className="availability-week-scroll" ref={scroll}>
      <div className="availability-week-grid" style={{ '--availability-week-rows': week.rowCount } as CSSProperties}>
        <div className="availability-week-gutter-heading" title={zone}>
          <span aria-hidden="true">{zone === conferenceTimeZone ? zone : 'Local'}</span>
          <span className="forum-sr-only">Time zone {zone}</span>
        </div>
        {week.days.map(day => (
          <div className="availability-week-date" key={day.date} title={dayFormat.format(calendarDate(day.date))}>
            <span>{weekdayFormat.format(calendarDate(day.date))}</span>
            <time dateTime={day.date}>{Number(day.date.slice(-2))}</time>
          </div>
        ))}
        <div className="availability-week-axis" aria-hidden="true">
          {week.axis.map(({ row, label, repeated }) => (
            <span key={row} style={{ gridRow: row + 1 }}>{label}{repeated && <small title="Repeated local time">↺</small>}</span>
          ))}
        </div>
        <div className="availability-week-lines" aria-hidden="true">
          {week.axis.map(({ row }) => <span key={row} style={{ gridRow: row + 1 }} />)}
        </div>
        {children}
      </div>
    </div>
  )
}

export function AvailabilityWeekCell({ quarter, className, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { quarter: AvailabilityQuarter }) {
  return <button type="button" {...props}
    className={className ? `availability-week-cell ${className}` : 'availability-week-cell'}
    style={{ gridRow: quarter.row + 1 }} />
}

export function moveAvailabilityFocus(event: KeyboardEvent<HTMLButtonElement>, week: AvailabilityWeek, position: number) {
  const day = Math.floor(position / week.rowCount)
  const row = position % week.rowCount
  const times = week.days[day].slots
  const index = times.findIndex(slot => slot.row === row)
  let next: number | undefined
  switch (event.key) {
    case 'ArrowUp':
    case 'ArrowDown': {
      const slot = times[index + (event.key === 'ArrowUp' ? -1 : 1)]
      if (slot) next = day * week.rowCount + slot.row
      break
    }
    case 'ArrowLeft':
    case 'ArrowRight': {
      const direction = event.key === 'ArrowLeft' ? -1 : 1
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
  if (next === undefined) return
  event.currentTarget.closest('.availability-week-days')
    ?.querySelector<HTMLButtonElement>(`[data-availability-position="${next}"]`)?.focus()
}
