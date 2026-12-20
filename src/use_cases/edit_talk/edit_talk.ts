import type { Account } from '../../domain/account.ts'
import { validateTalkInput, type Talk, type TalkInput } from '../../domain/talk.ts'
import type { SessionRepository } from '../../ports/repositories/session_repository.ts'
import type { Result } from '../result.ts'

export const editRequiresSignIn = { ok: false, error: 'sign_in_required', message: 'Sign in to edit this session.' } as const
const editConflict = { ok: false, error: 'conflict', message: 'This session changed. Reopen it to review the latest details.' } as const

export async function editTalk(
  sessions: Pick<SessionRepository, 'loadSession' | 'updateSession'>,
  account: Account | null,
  forumId: string,
  sessionId: string,
  input: TalkInput & { readonly expectedEditedAt: string | null },
  now: () => Date,
): Promise<Result<Talk>> {
  if (!account) return editRequiresSignIn
  const session = await sessions.loadSession(forumId, sessionId)
  if (!session) return { ok: false, error: 'not_found', message: 'This session could not be opened.' }
  if (session.author.did !== account.did) {
    return { ok: false, error: 'forbidden', message: 'Only the author can edit this session.' }
  }
  if ((session.editedAt ?? null) !== input.expectedEditedAt) return editConflict

  const fields = validateTalkInput(input)
  if (!fields.ok) return { ...fields, error: 'invalid_input' }
  const { title, abstract, estimatedDurationMinutes, presentationLanguage } = fields.value
  const unchanged = session.title === title
    && session.abstract === abstract
    && session.estimatedDurationMinutes === estimatedDurationMinutes
    && session.presentationLanguage === presentationLanguage
  if (unchanged) return { ok: true, value: session }

  // Give each revision a distinct time even when several changes share a clock tick.
  const previousTime = Date.parse(session.editedAt ?? session.publishedAt)
  const editedAt = new Date(Math.max(now().getTime(), previousTime + 1)).toISOString()
  const revised = await sessions.updateSession(session, { ...fields.value, editedAt })
  return revised ? { ok: true, value: revised } : editConflict
}
