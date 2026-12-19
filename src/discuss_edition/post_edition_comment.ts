import { createComment } from '../open_forum/create_comment.ts'
import { editionStage } from '../plan_edition/edition_stage.ts'
import { requireValue } from '../validation.ts'
import type { ForumEvent } from '../view_programme/model.ts'

export function postEditionComment(event: ForumEvent, actorId: string, text: string, now: number): ForumEvent {
  const stage = editionStage(event, now)
  requireValue(stage !== 'draft', 'Publish the programme to open its discussion.')
  requireValue(stage !== 'past', 'This programme has ended. Its discussion is read-only.')
  return { ...event, comments: [...(event.comments ?? []), createComment(actorId, text, now)] }
}
