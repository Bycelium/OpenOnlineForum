import { nonempty } from '../validation.ts'

export interface ForumIdentity {
  readonly id: string
  readonly title: string
  readonly description: string
}

export function createForum({ id, title, description }: ForumIdentity): ForumIdentity {
  return { id: nonempty(id, 'a forum ID'), title: nonempty(title, 'a forum name'), description: description.trim() }
}
