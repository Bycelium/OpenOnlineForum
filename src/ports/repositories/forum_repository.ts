import type { Forum } from '../../domain/forum.ts'

type AddForumResult = { ok: true; value: Forum } | { ok: false; forum: Forum }

export interface ForumRepository {
  /** Saves with a permanent slug, or returns the forum with the matching name. */
  addForum(forum: Omit<Forum, 'slug'>): Promise<AddForumResult>
  loadForum(forumId: string): Promise<Forum | null>
}
