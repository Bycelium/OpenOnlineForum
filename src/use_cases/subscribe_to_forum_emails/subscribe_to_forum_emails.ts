import { normalizeDeliveryEmail } from '../../domain/delivery_email.ts'
import type { ForumNewsletter } from '../../ports/forum_newsletter.ts'
import type { ForumRepository } from '../../ports/repositories/forum_repository.ts'
import type { Result } from '../result.ts'

export async function subscribeToForumEmails(
  forums: Pick<ForumRepository, 'loadForum'>,
  newsletter: Pick<ForumNewsletter, 'subscribe'>,
  forumId: string,
  email: string,
  now: () => Date = () => new Date(),
): Promise<Result<null>> {
  const forum = await forums.loadForum(forumId)
  if (!forum) {
    return { ok: false, error: 'not_found', message: 'The requested forum could not be opened.' }
  }
  const address = normalizeDeliveryEmail(email)
  if (!address) return { ok: false, error: 'invalid_input', message: 'Enter a valid email address.' }

  await newsletter.subscribe({
    forumId: forum.id,
    forumName: forum.name,
    email: address,
    submittedAt: now().toISOString(),
    wordingVersion: 'forum-proposals-v2',
  })
  return { ok: true, value: null }
}
