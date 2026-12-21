import { normalizeDeliveryEmail } from '../../domain/delivery_email.ts'
import type { ForumEmailSignup } from '../../domain/forum_email.ts'
import type { ForumRepository } from '../../ports/repositories/forum_repository.ts'
import type { Result } from '../result.ts'

export async function subscribeToForumEmails(
  forums: Pick<ForumRepository, 'loadForum'>,
  emails: { subscribe(signup: ForumEmailSignup): Promise<void> },
  forumId: string,
  email: string,
  now: () => Date = () => new Date(),
  options: { readonly wordingVersion?: string } = {},
): Promise<Result<null>> {
  const forum = await forums.loadForum(forumId)
  if (!forum) {
    return { ok: false, error: 'not_found', message: 'The requested forum could not be opened.' }
  }
  const address = normalizeDeliveryEmail(email)
  if (!address) return { ok: false, error: 'invalid_input', message: 'Enter a valid email address.' }

  await emails.subscribe({
    forumId: forum.id,
    forumName: forum.name,
    email: address,
    submittedAt: now().toISOString(),
    wordingVersion: options.wordingVersion ?? 'forum-digests-v1',
  })
  return { ok: true, value: null }
}
