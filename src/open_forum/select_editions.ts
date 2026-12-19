import { editionStage, publicationWindow } from '../plan_edition/edition_stage.ts'
import { programmeOpening } from '../plan_edition/label_edition.ts'
import type { ForumEvent } from '../view_programme/model.ts'
import type { ForumData } from './data.ts'

interface EditionSelection {
  actorId: string | null
  eventId: string | null
  forumId: string | null
  defaultForumId?: string
  organizerPage: boolean
  now: number
}

const stageOrder = { live: 0, confirmed: 1, draft: 2, past: 3 } as const

function programmeEnd(edition: ForumEvent) {
  return Math.max(...[...edition.published.slots, ...edition.published.blocks].map(item => Date.parse(item.end)))
}

export function nextEditionBoundary(editions: ForumEvent[], now: number) {
  const boundaries = editions.flatMap(edition => {
    const instants = [...edition.published.slots, ...edition.published.blocks].map(item => Date.parse(item.end))
    const opening = programmeOpening(edition.published)
    if (opening !== undefined) instants.push(opening)
    if (editionStage(edition, now) === 'draft') {
      const draftOpening = programmeOpening(edition.draft)
      if (draftOpening !== undefined) instants.push(draftOpening - publicationWindow, draftOpening)
    }
    return instants
  })
  return Math.min(...boundaries.filter(instant => instant > now))
}

export function selectEditions(data: ForumData, { actorId, eventId, forumId, defaultForumId, organizerPage, now }: EditionSelection) {
  const ownsEdition = (edition: ForumEvent) => actorId !== null && edition.organizerIds.includes(actorId)
  const isPublic = (edition: ForumEvent) => editionStage(edition, now) !== 'draft'
  const linked = data.events.find(item => item.id === eventId && (isPublic(item) || (organizerPage && ownsEdition(item))))
  const forum = data.forums.find(item => linked && item.editionIds.includes(linked.id)) ??
    data.forums.find(item => item.id === forumId) ?? data.forums.find(item => item.id === defaultForumId) ?? data.forums[0]
  const byId = new Map(data.events.map(edition => [edition.id, edition]))
  const editions = forum.editionIds.toReversed().flatMap(id => byId.get(id) ?? []).toSorted((left, right) => {
    const leftStage = editionStage(left, now)
    const rightStage = editionStage(right, now)
    return stageOrder[leftStage] - stageOrder[rightStage] ||
      (leftStage === 'past' ? programmeEnd(right) - programmeEnd(left) : 0)
  })
  const publicEditions = editions.filter(isPublic)
  const organizerEditions = editions.filter(ownsEdition)
  const activeEdition = publicEditions.find(edition => editionStage(edition, now) !== 'past') ?? null
  const draftEdition = organizerEditions.find(edition => editionStage(edition, now) === 'draft') ?? null
  const options = organizerPage ? organizerEditions : publicEditions
  const requestedEdition = options.find(edition => edition.id === linked?.id) ?? null
  return {
    forum, publicEditions, organizerEditions, activeEdition, draftEdition, requestedEdition,
    event: requestedEdition ?? options[0] ?? null,
  }
}
