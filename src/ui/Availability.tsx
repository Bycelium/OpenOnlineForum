import { useMemo } from 'react'
import { AvailabilityVote } from './AvailabilityVote'
import { AvailabilityWeekCalendar } from './AvailabilityWeekCalendar'
import { availabilityParticipantIds } from './availabilityTime'
import type { ForumPanelProps } from './props'

export function Availability({ event, profiles, actor, dispatch, zone }: ForumPanelProps) {
  const participantIds = useMemo(() => availabilityParticipantIds(event, profiles), [event, profiles])
  const notice = event.phase === 'live' ? 'Availability is closed.' : !actor ? 'Choose a demo profile to respond.' : null

  return (
    <section className="availability-panel" aria-label="Availability">
      {notice && <p className="availability-notice">{notice}</p>}
      <AvailabilityWeekCalendar event={event} zone={zone} participantIds={participantIds}>
        {week => (
          <AvailabilityVote key={`${event.id}:${actor?.id ?? ''}`}
            week={week} event={event} actor={actor} dispatch={dispatch} zone={zone} />
        )}
      </AvailabilityWeekCalendar>
    </section>
  )
}
