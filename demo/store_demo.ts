import { BrowserForumSnapshotStore, BrowserIdentityProvider } from '../src/open_forum/store_forum.ts'
import type { ForumSnapshotStore } from '../src/open_forum/local_forum_repository.ts'
import { editionStage, isBookingOpen } from '../src/plan_edition/edition_stage.ts'
import type { ForumEvent } from '../src/view_programme/model.ts'
import { addParticipants, emptySimulation, organizerId, respondToInvitations } from './simulate_forum.ts'

const conferenceKey = 'open-online-forum.organizer-simulation.conferences.v2'
const identityKey = 'open-online-forum.organizer-simulation.identity.v2'
const simulationVenue = 'https://example.org/venue'
export const simulationTimeZoneKey = 'open-online-forum.organizer-simulation.display-time-zone'

export function canGenerateSessions(edition: ForumEvent | null | undefined, now = Date.now()) {
  const stage = edition && editionStage(edition, now)
  return !stage || stage === 'draft' || stage === 'past'
}

function simulateEditions(repository: ForumSnapshotStore, now: () => number, random: () => number): ForumSnapshotStore {
  return {
    read: () => repository.read(),
    update: change => repository.update(current => {
      let next = change(current)
      const instant = now()
      const previousEditions = new Map(current.events.map(edition => [edition.id, edition]))
      if (next.events.some(edition => !previousEditions.has(edition.id))) {
        next = { ...next, events: next.events.map(edition =>
          !previousEditions.has(edition.id) && editionStage(edition, instant) === 'draft' && !edition.meetingUrl
            ? { ...edition, meetingUrl: simulationVenue }
            : edition,
        ) }
      }
      for (const edition of next.events) {
        if (edition.phase !== 'booking' || !isBookingOpen(edition, instant)) continue
        const previous = previousEditions.get(edition.id)
        if (previous?.phase !== 'planning' && previous?.phase !== 'extension') continue
        const earlierSlots = new Set(previous.published.slots.map(slot => slot.id))
        const hasNewOpening = edition.published.slots.some(slot => !earlierSlots.has(slot.id) &&
          Date.parse(slot.start) >= instant && edition.bookings.filter(booking => !booking.missed && booking.slotId === slot.id).length < slot.capacity)
        if (hasNewOpening) next = respondToInvitations(next, edition.id, instant, random)
      }
      return next
    }),
  }
}

export function createSimulation(storage: Storage, now = Date.now, random = Math.random) {
  const browserRepository = new BrowserForumSnapshotStore(storage, emptySimulation(), conferenceKey)
  const conferences = simulateEditions(browserRepository, now, random)
  const identity = new BrowserIdentityProvider(storage, organizerId, identityKey)

  async function reset() {
    function clearSimulation() {
      storage.removeItem(identityKey)
      storage.removeItem(simulationTimeZoneKey)
      storage.removeItem(conferenceKey)
    }
    const locks = globalThis.navigator?.locks
    if (locks) await locks.request(conferenceKey, clearSimulation)
    else clearSimulation()
  }

  return {
    conferences,
    identity,
    addSessions: (editionId?: string) => conferences.update(current => {
      const instant = now()
      const editionIds = new Set(current.forums[0].editionIds)
      const editions = current.events.filter(edition => editionIds.has(edition.id))
      const edition = editionId ? editions.find(item => item.id === editionId) : editions.find(item => !canGenerateSessions(item, instant))
      if (editionId && !edition) throw new Error('Choose an edition in this simulation.')
      if (!canGenerateSessions(edition, instant)) throw new Error('The edition has already opened for booking.')
      return addParticipants(current, instant, random)
    }),
    reset,
  }
}
