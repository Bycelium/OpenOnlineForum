import { useState } from 'react'
import type { FormEvent } from 'react'
import type { Availability as Vote, Interval, PollWindow } from '../core/model'
import { formatDate, formatTime, wallTime } from '../core/time'
import type { ForumPanelProps } from './props'
import './organizer.css'

const quarterHour = 15 * 60 * 1_000
const offsetFormatters = new Map<string, Intl.DateTimeFormat>()

export function intervalBoundaries(interval: Interval) {
  const end = Date.parse(interval.end)
  const boundaries: string[] = []
  for (let instant = Date.parse(interval.start); instant < end; instant += quarterHour) {
    boundaries.push(new Date(instant).toISOString())
  }
  boundaries.push(new Date(end).toISOString())
  return boundaries
}

export function intervalLabel(interval: Interval, zone: string) {
  const startOffset = offsetLabel(interval.start, zone)
  const endOffset = offsetLabel(interval.end, zone)
  const changed = startOffset !== endOffset
  const start = `${formatDate(interval.start, zone)}, ${formatTime(interval.start, zone)}${changed ? ` ${startOffset}` : ''}`
  const endTime = `${formatTime(interval.end, zone)}${changed ? ` ${endOffset}` : ''}`
  const sameDay = wallTime(interval.start, zone).slice(0, 10) === wallTime(interval.end, zone).slice(0, 10)
  return `${start} – ${sameDay ? endTime : `${formatDate(interval.end, zone)}, ${endTime}`}`
}

function offsetLabel(instant: string, zone: string) {
  let formatter = offsetFormatters.get(zone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en', {
      timeZone: zone, timeZoneName: 'shortOffset', hour: 'numeric', minute: 'numeric',
    })
    offsetFormatters.set(zone, formatter)
  }
  return formatter.formatToParts(Date.parse(instant)).find((part) => part.type === 'timeZoneName')?.value ?? ''
}

export function boundaryLabels(boundaries: string[], zone: string) {
  const localTimes = boundaries.map((instant) => wallTime(instant, zone))
  const repeats = new Set<string>()
  const seen = new Set<string>()
  for (const local of localTimes) {
    if (seen.has(local)) repeats.add(local)
    seen.add(local)
  }
  const date = localTimes[0]?.slice(0, 10)
  return boundaries.map((instant, index) => {
    const local = localTimes[index]
    const dateLabel = local.slice(0, 10) === date ? '' : `${formatDate(instant, zone)}, `
    return `${dateLabel}${formatTime(instant, zone)}${repeats.has(local) ? ` ${offsetLabel(instant, zone)}` : ''}`
  })
}

type Response = 'yes' | 'no' | 'partial'

const responses: { value: Response; label: string }[] = [
  { value: 'yes', label: 'Available' },
  { value: 'partial', label: 'Partly available' },
  { value: 'no', label: 'Unavailable' },
]

function responseFor(vote: Vote | undefined, window: PollWindow): Response | '' {
  if (!vote) return ''
  if (vote.ranges.length === 0) return 'no'
  if (vote.ranges.length === 1 && Date.parse(vote.ranges[0].start) === Date.parse(window.start) && Date.parse(vote.ranges[0].end) === Date.parse(window.end)) {
    return 'yes'
  }
  return 'partial'
}

function AvailabilityWindow({ window, vote, zone, canRespond, save }: {
  window: PollWindow
  vote?: Vote
  zone: string
  canRespond: boolean
  save: (ranges: Interval[]) => Promise<boolean>
}) {
  const boundaries = intervalBoundaries(window)
  const labels = boundaryLabels(boundaries, zone)
  const initial = responseFor(vote, window)
  const [response, setResponse] = useState<Response | ''>(initial)
  const [ranges, setRanges] = useState<Interval[]>(initial === 'partial' && vote ? vote.ranges.map(({ start, end }) => ({
    start: new Date(start).toISOString(),
    end: new Date(end).toISOString(),
  })) : [])
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!response || saving) return
    const available = response === 'yes' ? [{ start: window.start, end: window.end }] : []
    setSaving(true)
    try {
      setSaved(await save(response === 'partial' ? ranges : available))
    } finally {
      setSaving(false)
    }
  }

  function updateRange(index: number, key: 'start' | 'end', value: string) {
    setSaved(false)
    setRanges(ranges.map((range, itemIndex) => {
      if (itemIndex !== index) return range
      if (key === 'end') return { ...range, end: value }
      const nextBoundary = boundaries[boundaries.indexOf(value) + 1]
      return { start: value, end: Date.parse(value) < Date.parse(range.end) ? range.end : nextBoundary }
    }))
  }

  function addRange() {
    setSaved(false)
    setRanges([...ranges, { start: boundaries[0], end: boundaries[1] }])
  }

  return (
    <form className="availability-window" onSubmit={submit}>
      <div className="availability-window-heading">
        <div>
          <h3>{window.label}</h3>
          <p>{intervalLabel(window, zone)}</p>
        </div>
      </div>
      {canRespond ? (
        <>
          <fieldset className="availability-options" disabled={saving}>
            <legend className="scheduler-visually-hidden">Availability for {window.label}</legend>
            {responses.map(({ value, label }) => (
              <label key={value}>
                <input name={`availability-${window.id}`} type="radio" value={value} checked={response === value} onChange={() => {
                  setSaved(false)
                  setResponse(value)
                  if (value === 'partial' && ranges.length === 0) addRange()
                }} />
                <span>{label}</span>
              </label>
            ))}
          </fieldset>
          {response === 'partial' && (
            <div className="availability-ranges">
              {ranges.map((range, index) => (
                <div className="availability-range" key={index}>
                  <label className="organizer-field">
                    <span>Available from</span>
                    <select value={range.start} disabled={saving} onChange={(event) => updateRange(index, 'start', event.target.value)}>
                      {boundaries.slice(0, -1).map((instant, option) => <option key={instant} value={instant}>{labels[option]}</option>)}
                    </select>
                  </label>
                  <label className="organizer-field">
                    <span>Available until</span>
                    <select value={range.end} disabled={saving} onChange={(event) => updateRange(index, 'end', event.target.value)}>
                      {boundaries.map((instant, option) => Date.parse(instant) > Date.parse(range.start) && <option key={instant} value={instant}>{labels[option]}</option>)}
                    </select>
                  </label>
                  {ranges.length > 1 && <button type="button" className="organizer-text-button" disabled={saving} aria-label={`Remove availability time ${index + 1}`} onClick={() => {
                    setSaved(false)
                    setRanges(ranges.filter((_, itemIndex) => itemIndex !== index))
                  }}>Remove</button>}
                </div>
              ))}
              <button type="button" className="organizer-text-button" disabled={saving} onClick={addRange}>+ Add another time</button>
            </div>
          )}
          <div className="organizer-actions">
            <button className="organizer-secondary" disabled={saving || !response || (response === 'partial' && ranges.length === 0)} type="submit">Save availability</button>
            <div className="scheduler-status" role="status">{saved && 'Availability saved.'}</div>
          </div>
        </>
      ) : vote && (
        <div className="availability-saved">
          <p>{responses.find(({ value }) => value === initial)?.label}</p>
          {initial === 'partial' && <ul>{vote.ranges.map((range) => <li key={range.start}>{intervalLabel(range, zone)}</li>)}</ul>}
        </div>
      )}
    </form>
  )
}

export function Availability({ event, actor, dispatch, zone }: ForumPanelProps) {
  const windows = [...event.windows].sort((a, b) => Date.parse(a.start) - Date.parse(b.start))
  const isLive = event.phase === 'live'

  return (
    <section className="scheduler-panel" aria-labelledby="availability-heading">
      <header className="scheduler-heading">
        <h2 id="availability-heading">Your availability</h2>
        <p>{isLive ? 'The programme is live and availability is closed.' : 'Share when you can join the proposed event times.'} <span className="scheduler-timezone">{zone}</span></p>
      </header>
      {!actor && !isLive && <p className="scheduler-empty">Choose a demo profile to share your availability.</p>}
      {windows.length === 0 ? <p className="scheduler-empty">The organizer hasn’t proposed any times yet.</p> : (
        <div className="availability-list">
          {windows.map((window) => (
            <AvailabilityWindow key={`${event.id}:${window.id}:${actor?.id ?? ''}:${zone}`} window={window} zone={zone}
              vote={event.availability.find((vote) => vote.windowId === window.id && vote.personId === actor?.id)}
              canRespond={Boolean(actor) && !isLive} save={(ranges) => dispatch({ type: 'vote', windowId: window.id, ranges })} />
          ))}
        </div>
      )}
    </section>
  )
}
