import { useEffect, useMemo, useRef, useState } from 'react'
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react'
import type { ForumEvent } from '../core/model'
import { conferenceTimeZone } from '../core/time'
import { AvailabilityHeatmapLegend, availabilityCountLabel } from './AvailabilityHeatmap'
import { availabilityWeek, availabilityWeekStarts, intervalLabel, offsetLabel } from './availabilityTime'
import type { AvailabilityQuarter, AvailabilityWeek } from './availabilityTime'
import './availability-calendar.css'

export type { AvailabilityWeek } from './availabilityTime'

const weekFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
const weekdayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' })
const dayFormat = new Intl.DateTimeFormat('en-GB', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' })
const calendarDate = (date: string) => new Date(`${date}T00:00:00Z`)

export function AvailabilityWeekCalendar({ event, zone, participantIds, children }: {
  event: ForumEvent
  zone: string
  participantIds: string[]
  children: (week: AvailabilityWeek) => ReactNode
}) {
  const [selection, setSelection] = useState<{ eventId: string; week: string }>()
  const weeks = useMemo(() => availabilityWeekStarts(event.windows, zone), [event.windows, zone])
  const requestedWeek = selection?.eventId === event.id ? selection.week : undefined
  const selectedWeek = requestedWeek && weeks.includes(requestedWeek) ? requestedWeek : weeks[0]
  const week = useMemo(() => selectedWeek && availabilityWeek(event, selectedWeek, zone, participantIds),
    [event, selectedWeek, zone, participantIds])
  if (!week || !week.rowCount) return <p className="forum-empty">No proposed times.</p>

  const index = weeks.indexOf(selectedWeek)
  const previous = weeks[index - 1]
  const next = weeks[index + 1]

  function goToWeek(value: string | undefined) {
    if (value) setSelection({ eventId: event.id, week: value })
  }

  return (
    <div className="availability-calendar">
      <header className="availability-calendar-heading">
        <h2 aria-live="polite">{weekFormat.formatRange(calendarDate(week.days[0].date), calendarDate(week.days[6].date))}</h2>
        <div className="availability-week-navigation" aria-label="Proposed weeks">
          <button type="button" className="availability-week-button" aria-label="Previous proposed week"
            aria-disabled={!previous} onClick={() => goToWeek(previous)}>
            <span className="availability-week-chevron previous" aria-hidden="true" />
          </button>
          <button type="button" className="availability-week-button" aria-label="Next proposed week"
            aria-disabled={!next} onClick={() => goToWeek(next)}>
            <span className="availability-week-chevron" aria-hidden="true" />
          </button>
        </div>
      </header>
      <AvailabilityHeatmapLegend />
      {children(week)}
    </div>
  )
}

export function AvailabilityWeekGrid({ week, children }: { week: AvailabilityWeek; children: ReactNode }) {
  const scroll = useRef<HTMLDivElement>(null)
  const firstDate = week.days[0].date
  const firstProposed = week.days.findIndex(day => day.slots.length > 0)
  const { zone } = week

  useEffect(() => {
    const container = scroll.current
    const header = container?.querySelectorAll<HTMLElement>('.availability-week-date')[firstProposed]
    const gutter = container?.querySelector<HTMLElement>('.availability-week-gutter-heading')
    if (!container || !header || !gutter) return

    const revealFirstDay = () => {
      container.scrollLeft = header.offsetLeft - gutter.offsetWidth
    }

    container.scrollTop = 0
    revealFirstDay()
    const resize = new ResizeObserver(revealFirstDay)
    resize.observe(container)
    return () => resize.disconnect()
  }, [firstDate, firstProposed, zone])

  return (
    <div className="availability-week-scroll" ref={scroll}>
      <div className="availability-week-grid" style={{ '--availability-week-rows': week.rowCount } as CSSProperties}>
        <div className="availability-week-gutter-heading" aria-hidden="true" />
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

export function AvailabilityWeekCell({ quarter, zone, className, style, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { quarter: AvailabilityQuarter; zone: string }) {
  const { full, partial, unavailable, unknown } = quarter.counts
  const answered = full + partial + unavailable
  const intensity = full === 0 ? 0 : Math.ceil(full / (answered + unknown) * 4)
  const offset = offsetLabel(quarter.start, zone)
  const time = intervalLabel(quarter, zone)
  const timeZone = zone === conferenceTimeZone ? conferenceTimeZone : offset
  const label = `${time}${offset === offsetLabel(quarter.end, zone) ? ` ${timeZone}` : ''}. ${availabilityCountLabel(quarter.counts)}`
  return <button type="button" aria-label={label} title={label} {...props}
    className={className ? `availability-week-cell ${className}` : 'availability-week-cell'}
    style={{ ...style, gridRow: quarter.row + 1 }} data-intensity={intensity} data-answered={answered > 0} />
}
