import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { Availability as PersonAvailability, PollWindow } from '../core/model'
import { formatUtcDateRange } from '../core/time'
import { AvailabilityEditor } from './AvailabilityEditor'
import { intervalLabel, localDay, proposalStartDate } from './availabilityTime'
import type { ForumPanelProps } from './props'

function proposalLabel(window: PollWindow, zone: string) {
  return window.dateOnly ? `${formatUtcDateRange(window)} UTC` : intervalLabel(window, zone, 'full')
}

export function Availability({ event, actor, dispatch, zone, availability, zoneControl }: ForumPanelProps & {
  availability: PersonAvailability[]
  zoneControl?: ReactNode
}) {
  const [selection, setSelection] = useState<{ windowId?: string; date?: string }>()
  const heading = useRef<HTMLHeadingElement>(null)
  const focusHeading = useRef(false)
  const windows = useMemo(() => event.windows.toSorted((a, b) => Date.parse(a.start) - Date.parse(b.start)), [event.windows])
  const proposed = windows.find(window => window.id === selection?.windowId)
  const calendarOpen = Boolean(proposed || (actor && (!windows.length || (selection && !selection.windowId))))
  const today = localDay(new Date().toISOString(), zone)
  const proposedDate = proposed && proposalStartDate(proposed, zone)
  const selectedDate = selection?.date ?? proposedDate ?? today
  const saved = availability.find(calendar => calendar.personId === actor?.id)?.ranges

  useLayoutEffect(() => {
    if (!focusHeading.current) return
    heading.current?.focus()
    focusHeading.current = false
  }, [calendarOpen])

  function openCalendar(windowId?: string) {
    focusHeading.current = true
    setSelection({ windowId })
  }

  function closeCalendar() {
    focusHeading.current = true
    setSelection(undefined)
  }

  return (
    <section className="availability-panel" aria-label="Availability">
      {calendarOpen && windows.length > 0 && (
        <button type="button" className="forum-button availability-proposals-back" onClick={closeCalendar}>
          <span aria-hidden="true">←</span> All date proposals
        </button>
      )}
      <header className="availability-proposals-heading">
        <div>
          <h2 ref={heading} tabIndex={-1}>{calendarOpen ? proposed?.label ?? 'My availability' : 'Proposed dates'}</h2>
          {calendarOpen && proposed && <p className="availability-notice">{proposalLabel(proposed, zone)}</p>}
        </div>
        {zoneControl ?? <div className="availability-zone"><span>Time zone</span><strong>{zone}</strong></div>}
      </header>
      {!calendarOpen && windows.some(window => window.dateOnly) && (
        <p className="availability-notice">Date ranges use UTC. The calendar shows times in your selected time zone.</p>
      )}
      {!calendarOpen && (windows.length ? (
        <ul className="availability-proposals">
          {windows.map(window => (
            <li key={window.id}>
              <button type="button" className="availability-proposal" onClick={() => openCalendar(window.id)}>
                <strong>{window.label}</strong>
                <span>{proposalLabel(window, zone)}</span>
                <span className="availability-proposal-chevron" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      ) : <p className="forum-empty">No dates have been proposed.</p>)}
      {!calendarOpen && actor && (
        <button type="button" className="forum-button availability-open-calendar" onClick={() => openCalendar()}>Open my calendar</button>
      )}
      <AvailabilityEditor key={actor?.id ?? 'guest'} event={event} dispatch={dispatch} zone={zone} availability={availability}
        saved={saved ?? []} visible={calendarOpen} canEdit={Boolean(actor)} today={today} selectedDate={selectedDate}
        comparisonWindowId={proposed?.id}
        preferredTime={selectedDate === proposedDate && !proposed?.dateOnly ? proposed?.start : undefined}
        onDateChange={date => setSelection(previous => ({ ...previous, date }))} />
    </section>
  )
}
