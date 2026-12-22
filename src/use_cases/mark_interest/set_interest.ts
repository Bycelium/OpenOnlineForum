import type { Account } from '../../domain/account.ts'
import { BookmarkPermissionRequired, type BookmarkRepository } from '../../ports/repositories/bookmark_repository.ts'
import type { SessionRepository } from '../../ports/repositories/session_repository.ts'
import type { Result } from '../result.ts'

export async function setInterest(
  { sessions, bookmarks }: { sessions: Pick<SessionRepository, 'loadSession'>; bookmarks: BookmarkRepository },
  participant: Account | null,
  forumId: string,
  sessionId: string,
  interested: boolean,
): Promise<Result<null>> {
  if (!participant) {
    return { ok: false, error: 'sign_in_required', message: 'Sign in to change your interest.' }
  }
  const talk = await sessions.loadSession(forumId, sessionId)
  if (!talk) return { ok: false, error: 'not_found', message: 'This session could not be opened.' }
  if (participant.did === talk.author.did) {
    return interested
      ? { ok: true, value: null }
      : { ok: false, error: 'forbidden', message: 'Your own talks are always included in your interests.' }
  }

  try {
    await bookmarks.setInterest(participant.did, talk.id, interested)
  } catch (error) {
    if (!(error instanceof BookmarkPermissionRequired)) throw error
    return {
      ok: false, error: 'forbidden',
      message: 'This account cannot change bookmarks. Sign out and sign in with bookmark permission to try again.',
    }
  }
  return { ok: true, value: null }
}
