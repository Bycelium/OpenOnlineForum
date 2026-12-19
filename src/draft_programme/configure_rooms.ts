import { validFormat } from '../open_forum/model.ts'
import { requireValue } from '../validation.ts'
import type { ForumEvent, Slot } from '../view_programme/model.ts'

export function mainRoom(event: ForumEvent) {
  return event.rooms.find(room => room.kind === 'room')
}

export function roomsRequiringDestinations(event: ForumEvent) {
  const ids = new Set(event.published.slots.map(slot => slot.roomId))
  const main = mainRoom(event)
  if (main) ids.add(main.id)
  return ids
}

export function checkRoomSlot(event: ForumEvent, slot: Slot): void {
  const room = event.rooms.find(r => r.id === slot.roomId)
  requireValue(room, 'Select a room for every slot.')
  validFormat(slot.format)
  requireValue(room.formats.includes(slot.format), `${room.name} does not support this format.`)
  requireValue(Number.isSafeInteger(slot.capacity) && slot.capacity >= 1, 'Capacity must be a positive whole number.')
  if (slot.format !== 'poster') requireValue(slot.capacity === 1, 'Each talk, panel or workshop slot holds one session.')
}
