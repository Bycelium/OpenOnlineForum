import { conferenceTimeZone } from '../time.ts'
import type { ForumEvent, Round } from '../view_programme/model.ts'

const month = new Intl.DateTimeFormat('en-GB', { timeZone: conferenceTimeZone, month: 'long', year: 'numeric' })
const day = new Intl.DateTimeFormat('en-GB', { timeZone: conferenceTimeZone, day: 'numeric' })

export function programmeOpening(round: Round): number | undefined {
  const opening = round.blocks.find(block => block.kind === 'opening')
  if (opening) return Date.parse(opening.start)
  const firstItem = [...round.blocks, ...round.slots].reduce((start, item) => Math.min(start, Date.parse(item.start)), Infinity)
  return Number.isFinite(firstItem) ? firstItem : undefined
}

function isDraft(event: ForumEvent): boolean {
  return event.phase === 'gathering' || event.phase === 'planning'
}

export function editionDate(event: ForumEvent): number | undefined {
  if (!isDraft(event)) return programmeOpening(event.published)
  return programmeOpening(event.draft) ?? (event.planningStart ? Date.parse(event.planningStart) : undefined)
}

function monthPart(instant: number) {
  const dayOfMonth = Number(day.format(instant))
  return dayOfMonth <= 10 ? 'Early' : dayOfMonth <= 20 ? 'Mid' : 'Late'
}

export function editionLabel(event: ForumEvent, siblings: readonly ForumEvent[] = []): string {
  const draft = isDraft(event)
  const start = editionDate(event)
  if (start === undefined || !Number.isFinite(start)) return draft ? 'Draft · Date undecided' : 'Date undecided'

  const label = month.format(start)
  const part = monthPart(start)
  const canDistinguish = siblings.some(other => {
    if (other.id === event.id || isDraft(other) !== draft) return false
    const otherStart = editionDate(other)
    return otherStart !== undefined && Number.isFinite(otherStart) && month.format(otherStart) === label && monthPart(otherStart) !== part
  })
  if (!canDistinguish) return draft ? `Draft for ${label}` : label

  return draft ? `Draft for ${part.toLowerCase()} ${label}` : `${part} ${label}`
}
