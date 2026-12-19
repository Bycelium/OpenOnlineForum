import { nonempty } from '../validation.ts'
import type { Comment } from './model.ts'

export function createComment(personId: string, text: string, now = Date.now()): Comment {
  return { id: crypto.randomUUID(), personId, text: nonempty(text, 'a comment'), createdAt: new Date(now).toISOString() }
}
