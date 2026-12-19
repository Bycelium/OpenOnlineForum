import { useMemo } from 'react'
import type { Availability } from './model'
import { AvailabilityMonthCalendar } from './browse_availability_month'
import { indexAvailability } from './measure_availability'

export function AvailabilityHeatmap({ availability, participantIds, zone, initialDate, scheduledDates, actionLabel = 'Show timetable', disabled, onSelect }: {
  availability: Availability[]
  participantIds: string[]
  zone: string
  initialDate?: string
  scheduledDates?: string[]
  actionLabel?: string
  disabled?: boolean
  onSelect?: (start: string, date: string) => void
}) {
  const index = useMemo(() => indexAvailability(availability, participantIds), [availability, participantIds])
  return (
    <AvailabilityMonthCalendar {...{ zone, index, initialDate, scheduledDates }}>
      {({ best, days }, summary) => {
        const day = days.find(day => day.slots.some(slot => slot.start === best?.start)) ?? days[0]
        const start = best?.start ?? day.slots.find(slot => slot.row >= 36)?.start ?? day.slots[0]?.start
        return <>
          {summary}
          {onSelect && start && <button type="button" className="forum-button availability-selection-action" disabled={disabled}
            onClick={() => onSelect(start, day.date)}>{actionLabel}</button>}
        </>
      }}
    </AvailabilityMonthCalendar>
  )
}
