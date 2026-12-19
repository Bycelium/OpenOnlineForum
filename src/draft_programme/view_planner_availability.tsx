import { formats } from '../open_forum/model'
import type { Format } from '../open_forum/model'

type Counts = Record<Format, number>

const pluralNames: Record<Format, string> = { talk: 'Talks', panel: 'Panels', workshop: 'Workshops', poster: 'Posters' }

export function PlannerAvailabilityCount({ available, total }: { available: number; total: number }) {
  const width = 2 * String(total).length + 1
  return <strong className="planner-availability-count" style={{ minInlineSize: `${width}ch` }}>
    <span aria-hidden="true">{available}/{total}</span>
    <span className="forum-sr-only">{available} of {total}</span>
  </strong>
}

export function PlannerAvailability({ counts, waiting, period, describedBy }: {
  counts: Counts
  waiting: Counts
  period: string
  describedBy: string
}) {
  return <div className="planner-availability" aria-live="polite" aria-atomic="true">
    <p className="planner-availability-period" title={period}>{period}</p>
    <ul aria-describedby={describedBy}>
      {formats.map(format => <li key={format} data-category={format}>
        {pluralNames[format]} <PlannerAvailabilityCount available={counts[format]} total={waiting[format]} />
      </li>)}
    </ul>
  </div>
}
