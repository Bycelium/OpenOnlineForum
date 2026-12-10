import { useState } from 'react'
import type { Availability as PersonAvailability } from '../core/model'
import { AvailabilityEditor } from './AvailabilityEditor'
import { AvailabilityHeatmap } from './AvailabilityHeatmap'
import type { ForumPanelProps } from './props'

export function Availability({ event, actor, dispatch, zone, availability }: ForumPanelProps & { availability: PersonAvailability[] }) {
  const [view, setView] = useState<'personal' | 'conference'>('personal')
  const showCalendar = Boolean(actor) && view === 'personal'
  const saved = availability.find(calendar => calendar.personId === actor?.id)?.ranges

  return (
    <section className="availability-panel" aria-label="Availability">
      {actor && (
        <div className="availability-view-switch" role="group" aria-label="Availability view">
          <button type="button" className="forum-button" aria-pressed={showCalendar} onClick={() => setView('personal')}>My availability</button>
          <button type="button" className="forum-button" aria-pressed={!showCalendar} onClick={() => setView('conference')}>Conference heatmap</button>
        </div>
      )}
      {actor && <AvailabilityEditor key={actor.id} event={event} dispatch={dispatch} zone={zone} saved={saved ?? []} visible={showCalendar} />}
      {!showCalendar && (
        <>
          {!actor && <h2 className="availability-view-title">Conference heatmap</h2>}
          <p className="availability-notice">Response counts for this conference’s attendees and proposed times.</p>
          <AvailabilityHeatmap event={event} zone={zone} availability={availability} />
        </>
      )}
    </section>
  )
}
