import type { Account } from '../../domain/account.ts'
import { validateTalkInput, type Talk, type TalkInput } from '../../domain/talk.ts'
import type { ForumRepository } from '../../ports/repositories/forum_repository.ts'
import type { SessionRepository } from '../../ports/repositories/session_repository.ts'
import type { Result } from '../result.ts'

export async function publishTalk(
  { forums, sessions }: { forums: Pick<ForumRepository, 'loadForum'>; sessions: Pick<SessionRepository, 'addSession'> },
  account: Account | null,
  forumId: string,
  input: TalkInput,
  now: () => Date = () => new Date(),
): Promise<Result<Talk>> {
  if (!account) {
    return { ok: false, error: 'sign_in_required', message: 'Sign in to publish a session.' }
  }
  const forum = await forums.loadForum(forumId)
  if (!forum) {
    return { ok: false, error: 'not_found', message: 'The requested forum could not be opened.' }
  }

  const fields = validateTalkInput(input)
  if (!fields.ok) return { ...fields, error: 'invalid_input' }
  const session = await sessions.addSession({
    id: crypto.randomUUID(),
    forumId,
    ...fields.value,
    format: 'talk',
    author: { did: account.did, handle: account.handle },
    publishedAt: now().toISOString(),
  })
  return { ok: true, value: session }
}
