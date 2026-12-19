import { nonempty, requireValue } from '../validation.ts'
import type { ForumEvent } from '../view_programme/model.ts'

export function createEdition(actorId: string, events: ForumEvent[], editionId: string): ForumEvent {
  const id = nonempty(editionId, 'an edition ID')
  requireValue(!events.some(item => item.id === id), 'This edition already exists.')
  return {
    id, phase: 'gathering', organizerIds: [actorId],
    sessions: [], sessionIds: [], rooms: [],
    published: { slots: [], blocks: [] }, draft: { slots: [], blocks: [] }, bookings: [], meetingUrl: '',
  }
}
