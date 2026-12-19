import { activeBooking } from '../claim_slot/check_booking.ts'
import { applyAvailabilityCommand } from '../share_availability/calendar.ts'
import type { AvailabilityChange } from '../share_availability/model.ts'
import { requireValue } from '../validation.ts'
import { applyForumCommand } from './apply_forum_command.ts'
import type { ForumData } from './data.ts'
import type { ForumRepository, IdentityProvider } from './forum_repository.ts'

export interface ForumSnapshotStore {
  read(): ForumData
  update(change: (data: ForumData) => ForumData): Promise<ForumData>
}

export function bindForumRepository(snapshots: ForumSnapshotStore, identity: IdentityProvider, now = Date.now,
  subscribeExternal?: ForumRepository['subscribe']): ForumRepository {
  return {
    load: async () => snapshots.read(),
    async execute({ actorId, editionId, command, booking }) {
      let undo: AvailabilityChange[] = []
      const data = await snapshots.update(current => {
        requireValue(identity.current() === actorId, 'The active profile changed. Review this action and try again.')
        const instant = now()
        if (booking) {
          requireValue(actorId === booking.actorId, 'The active profile changed. Reopen the booking to continue.')
          const edition = current.events.find(item => item.id === editionId)
          const slotId = edition ? activeBooking(edition, booking.sessionId, instant)?.slotId ?? null : null
          requireValue(slotId === booking.slotId, 'This booking changed. Return to the programme to review the current booking.')
        }
        if (command.type === 'edit-availability' || command.type === 'restore-availability') {
          const result = applyAvailabilityCommand(current, actorId, command)
          undo = result.undo
          return result.data
        }
        return applyForumCommand(current, editionId, actorId, command, instant)
      })
      return { data, undo }
    },
    subscribe(onChange) {
      return subscribeExternal?.(onChange) ?? (() => {})
    },
  }
}

export function createMemoryForumRepository(seed: ForumData, identity: IdentityProvider, now = Date.now): ForumRepository {
  let data = structuredClone(seed)
  const snapshots: ForumSnapshotStore = {
    read: () => structuredClone(data),
    async update(change) {
      data = change(structuredClone(data))
      return structuredClone(data)
    },
  }
  return bindForumRepository(snapshots, identity, now)
}
