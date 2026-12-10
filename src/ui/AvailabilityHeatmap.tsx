import type { availabilityForInterval } from '../core/actions'
import './availability-heatmap.css'

export function availabilityCountLabel(counts: ReturnType<typeof availabilityForInterval>) {
  const labels = [`${counts.full} available`]
  if (counts.partial > 0) labels.push(`${counts.partial} partly available`)
  labels.push(`${counts.unavailable} unavailable`, `${counts.unknown} unanswered`)
  return labels.join(', ')
}

export function AvailabilityHeatmapLegend() {
  return (
    <ul className="availability-heatmap-legend" aria-label="Availability heatmap legend">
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
