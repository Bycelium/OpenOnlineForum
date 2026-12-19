import { overlaps } from '../time.ts'
import type { Room, Slot } from '../view_programme/model.ts'

export function venueLink(value: string): string | null {
  const url = URL.parse(value.trim())
  return url && ['https:', 'http:'].includes(url.protocol) && url.hostname ? url.href : null
}

export function roomDestination(room: Room): string {
  return room.destination.trim() || room.name
}

export function parallelRoomProblem(rooms: Room[], slots: Slot[]): string | null {
  const destinations = new Map(rooms.map(room => [room.id, roomDestination(room)]))
  for (const [index, slot] of slots.entries()) {
    const destination = destinations.get(slot.roomId)
    if (!destination) continue
    const conflict = slots.slice(index + 1).some(other => other.roomId !== slot.roomId &&
      destinations.get(other.roomId)?.toLowerCase() === destination.toLowerCase() && overlaps(slot, other))
    if (conflict) return `Two simultaneous slots use breakout destination “${destination}”. Assign separate destinations.`
  }
  return null
}
