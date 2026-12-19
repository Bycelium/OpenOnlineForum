import { previewProgramme, programmeHasEnded } from '../draft_programme/preview_programme.ts'
import type { ForumEvent, Round } from '../view_programme/model.ts'
import { parallelRoomProblem, venueLink } from './edition_venue.ts'
import { editionDate, editionLabel, programmeOpening } from './label_edition.ts'

export type EditionStage = 'draft' | 'confirmed' | 'live' | 'past'

export const publicationWindow = 28 * 24 * 60 * 60 * 1_000

export function editionStage(event: ForumEvent, now = Date.now()): EditionStage {
  if (programmeHasEnded(event, now)) return 'past'
  if (event.phase === 'live') return 'live'
  if (event.phase === 'booking' || event.phase === 'extension') {
    const start = programmeOpening(event.published)
    return start !== undefined && start <= now ? 'live' : 'confirmed'
  }
  return 'draft'
}

export function isBookingOpen(event: ForumEvent, now = Date.now()): boolean {
  return editionStage(event, now) === 'confirmed'
}

export function publicationProblem(event: ForumEvent, editions: ForumEvent[], now = Date.now(), reviewedRound?: Round): string | null {
  const stage = editionStage(event, now)
  if (stage === 'past') return 'This programme has ended. Start a new edition to publish more slots.'
  if (stage === 'live') return 'The programme has opened. Publication is closed.'
  if (event.phase !== 'planning' && event.phase !== 'extension') return 'Publication is unavailable in the current phase.'

  if (event.phase === 'planning') {
    const active = editions.find(edition => {
      if (edition.id === event.id) return false
      const stage = editionStage(edition, now)
      return stage === 'confirmed' || stage === 'live'
    })
    if (active) {
      const label = editionDate(active) === undefined ? 'An edition' : `The ${editionLabel(active)} edition`
      return `${label} is already confirmed or live in this forum. Wait for its programme to end before publishing.`
    }
  }

  const round = reviewedRound ?? previewProgramme(event).round
  const opening = (event.phase === 'extension' ? event.published : round).blocks.find(block => block.kind === 'opening')
  const start = opening ? Date.parse(opening.start) : undefined
  if (event.phase === 'planning' && start !== undefined) {
    if (start <= now) return 'Move the opening to a future time before publishing.'
    if (start > now + publicationWindow) return 'Schedule the opening within the next 28 days to publish.'
  }

  if (start !== undefined && [...round.slots, ...round.blocks].some(item => Date.parse(item.end) > start + publicationWindow)) {
    return 'End the programme within 28 days of its opening.'
  }
  if (event.phase === 'planning' && !venueLink(event.meetingUrl)) return 'Enter an HTTP or HTTPS meeting URL before publishing.'
  return parallelRoomProblem(event.rooms, round.slots)
}
