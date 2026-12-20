import type { Session } from '../../domain/session.ts'
import type { TalkInput } from '../../domain/talk.ts'

export interface SessionRepository {
  /** Saves with a permanent slug unique within the forum. */
  addSession(session: Omit<Session, 'slug' | 'editedAt'>): Promise<Session>
  loadSession(forumId: string, sessionId: string): Promise<Session | null>
  /** Returns null if the current session has changed since it was loaded. */
  updateSession(
    expected: Session,
    changes: TalkInput & { readonly editedAt: string },
  ): Promise<Session | null>
}
