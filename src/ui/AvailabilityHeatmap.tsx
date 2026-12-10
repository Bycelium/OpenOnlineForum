import { useMemo, useState } from 'react'
import type { Availability, ForumEvent, Interval, PollWindow } from '../core/model'
import { conferenceTimeZone } from '../core/time'
import { AvailabilityWeekCell, AvailabilityWeekGrid, AvailabilityWeekHeading, moveAvailabilityFocus } from './AvailabilityWeekCalendar'
import { availabilityCountLabel, availabilityHeatmapLevel, availabilityWeek, availabilityWeekStarts, intervalLabel, offsetLabel, proposalStartDate, weekStartForDate } from './availabilityTime'
import type { AvailabilityWeek, ConferenceQuarter } from './availabilityTime'
import './availability-heatmap.css'

type SelectedTime = Interval & { windowId: string }

function HeatmapLegend() {
  return (
    <ul className="availability-heatmap-legend" aria-label="Availability heatmap legend">
      <li><span aria-hidden="true" data-intensity="2" data-proposed /> Proposed time</li>
      <li><span aria-hidden="true" data-intensity="0" data-answered="false" /> Unanswered</li>
      <li><span aria-hidden="true" data-intensity="0" /> None available</li>
      <li className="availability-heatmap-scale">
        Fewer available
        <span aria-hidden="true" data-intensity="1" />
        <span aria-hidden="true" data-intensity="2" />
        <span aria-hidden="true" data-intensity="3" />
        <span aria-hidden="true" data-intensity="4" />
        {' '}More available
      </li>
    </ul>
  )
}

function HeatmapWeek({ week, windows, onSelect }: {
  week: AvailabilityWeek<ConferenceQuarter>
  windows: PollWindow[]
  onSelect?: (time: SelectedTime) => void
}) {
  const [selectedStart, setSelectedStart] = useState('')
  const [selectedWindow, setSelectedWindow] = useState('')
  const [focused, setFocused] = useState<number>()
  const { zone } = week
  const firstProposedDay = week.days.findIndex(day => day.slots.some(quarter => quarter.windowIds.length))
  const firstDay = firstProposedDay >= 0 ? firstProposedDay : week.days.findIndex(day => day.slots.length > 0)
  const firstDaySlots = week.days[firstDay].slots
  const proposed = firstDaySlots.find(quarter => quarter.windowIds.length)
  const dateOnly = windows.some(window => window.dateOnly && proposed?.windowIds.includes(window.id))
  const morning = firstDaySlots.find(quarter => week.axis.some(label => label.row === quarter.row && label.label === '08:00'))
  const preferred = dateOnly ? morning : proposed
  const initial = preferred ?? proposed ?? morning ?? firstDaySlots[0]
  const activePosition = focused ?? firstDay * week.rowCount + initial.row
  const quarters = useMemo(() => week.days.map(day => day.slots.map(quarter => {
    const startOffset = offsetLabel(quarter.start, zone)
    const endOffset = offsetLabel(quarter.end, zone)
    const location = zone === conferenceTimeZone ? zone : startOffset
    const label = `${intervalLabel(quarter, zone)}${startOffset === endOffset ? ` ${location}` : ''}`
    return { ...quarter, label, countLabel: availabilityCountLabel(quarter.counts) }
  })), [week, zone])
  const active = quarters.flat().find(quarter => quarter.start === selectedStart)
  const activeWindows = active ? windows.filter(window => active.windowIds.includes(window.id)) : []
  const windowId = activeWindows.find(window => window.id === selectedWindow)?.id ?? activeWindows[0]?.id

  return (
    <>
      <div className="availability-heatmap-detail" role="status">
        {active
          ? <><strong>{active.label}</strong> · {active.countLabel}</>
          : 'Select a time to see its response counts.'}
      </div>
      <AvailabilityWeekGrid week={week} initialDay={firstDay} initialRow={Math.max(0, initial.row - (proposed && !dateOnly ? 4 : 0))}>
        <div className="availability-week-days" role="group" aria-label="Conference availability times">
          {quarters.map((times, day) => (
            <div key={week.days[day].date} className="availability-week-day">
              {times.map(quarter => {
                const { answered, intensity } = availabilityHeatmapLevel(quarter.counts)
                const position = day * week.rowCount + quarter.row
                const isProposed = quarter.windowIds.length > 0
                const label = `${quarter.label}. ${isProposed ? 'Proposed time' : 'Nearby time'}. ${quarter.countLabel}`
                return (
                  <AvailabilityWeekCell key={quarter.start} quarter={quarter}
                    aria-label={label} title={label} aria-pressed={quarter.start === selectedStart}
                    className="availability-heatmap-quarter" data-intensity={intensity} data-answered={answered} data-proposed={isProposed || undefined}
                    data-availability-position={position} tabIndex={position === activePosition ? 0 : -1}
                    onFocus={() => setFocused(position)} onKeyDown={event => moveAvailabilityFocus(event, week, position)}
                    onClick={() => {
                      setSelectedStart(quarter.start === selectedStart ? '' : quarter.start)
                      setSelectedWindow('')
                    }}>
                    {answered ? quarter.counts.full : undefined}
                  </AvailabilityWeekCell>
                )
              })}
            </div>
          ))}
        </div>
      </AvailabilityWeekGrid>
      {active && onSelect && windowId && (
        <div className="organizer-actions">
          {activeWindows.length > 1 && (
            <label className="organizer-field">
              <span>Proposed window for this time</span>
              <select value={windowId} onChange={change => setSelectedWindow(change.currentTarget.value)}>
                {activeWindows.map(window => <option key={window.id} value={window.id}>{window.label}</option>)}
              </select>
            </label>
          )}
          <button type="button" className="organizer-text-button" onClick={() => onSelect({ windowId, start: active.start, end: active.end })}>Use this time</button>
        </div>
      )}
    </>
  )
}

export function AvailabilityHeatmap({ event, zone, availability, onSelect }: {
  event: ForumEvent
  zone: string
  availability: Availability[]
  onSelect?: (time: SelectedTime) => void
}) {
  const [selection, setSelection] = useState<string>()
  const weeks = useMemo(() => availabilityWeekStarts(event.windows, zone), [event.windows, zone])
  const first = event.windows.toSorted((left, right) => Date.parse(left.start) - Date.parse(right.start))[0]
  const proposedWeek = first && weekStartForDate(proposalStartDate(first, zone))
  const selected = selection && weeks.includes(selection) ? selection : proposedWeek
  const week = useMemo(() => selected && availabilityWeek(event, selected, zone, availability), [event, selected, zone, availability])
  if (!week || !week.rowCount) return <p className="forum-empty">No conference availability counts for this week.</p>

  const index = weeks.indexOf(selected)
  return (
    <div className="availability-calendar">
      <AvailabilityWeekHeading week={week} previous={weeks[index - 1]} next={weeks[index + 1]} onChange={setSelection} />
      <p className="availability-notice">Counts include the proposed dates and the week on each side.</p>
      <HeatmapLegend />
      <HeatmapWeek key={`${selected}:${zone}`} week={week} windows={event.windows} onSelect={onSelect} />
    </div>
  )
}
