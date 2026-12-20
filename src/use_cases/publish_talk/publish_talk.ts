import { sessionPath } from '../../app/paths.ts'
import type { Account } from '../../domain/account.ts'
import { validateTalkInput, type Talk, type TalkInput } from '../../domain/talk.ts'
import type { ForumNewsletter } from '../../ports/forum_newsletter.ts'
import type { ForumRepository } from '../../ports/repositories/forum_repository.ts'
import type { SessionRepository } from '../../ports/repositories/session_repository.ts'
import type { Result } from '../result.ts'

type PublishTalkResult =
  | Extract<Result<Talk>, { ok: false }>
  | { ok: true; value: Talk; newsletter: 'accepted' | 'failed' }

export async function publishTalk(
  { forums, sessions }: { forums: Pick<ForumRepository, 'loadForum'>; sessions: Pick<SessionRepository, 'addSession'> },
  newsletter: Pick<ForumNewsletter, 'publishSession'>,
  account: Account | null,
  forumId: string,
  input: TalkInput,
  now: () => Date = () => new Date(),
): Promise<PublishTalkResult> {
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
  try {
    await newsletter.publishSession({
      forumId: forum.id,
      sessionId: session.id,
      forumName: forum.name,
      sessionTitle: session.title,
      authorHandle: session.author.handle,
      publishedAt: session.publishedAt,
      sessionPath: sessionPath(forum.slug, session.slug),
    })
    return { ok: true, value: session, newsletter: 'accepted' }
  } catch {
    return { ok: true, value: session, newsletter: 'failed' }
  }
}
