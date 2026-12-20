import type { Forum } from '../../domain/forum.ts'
import type { Account } from '../../domain/account.ts'
import type { ForumRepository } from '../../ports/repositories/forum_repository.ts'
import type { Result } from '../result.ts'

export const maxForumNameLength = 160
export const maxForumDescriptionLength = 500

export interface CreateForumInput {
  name: string
  description?: string
}

export type CreateForumResult = Result<Forum> | { ok: false; error: 'name_taken'; forum: Forum; message: string }

export async function createForum(
  repository: Pick<ForumRepository, 'addForum'>,
  account: Account | null,
  input: CreateForumInput,
): Promise<CreateForumResult> {
  if (!account) {
    return { ok: false, error: 'sign_in_required', message: 'Sign in to create a forum.' }
  }

  const name = input.name.trim()
  if (!name || name.length > maxForumNameLength) {
    return { ok: false, error: 'invalid_input', message: `Enter a forum name of 1 to ${maxForumNameLength} characters.` }
  }
  const description = input.description?.trim()
  if (description && description.length > maxForumDescriptionLength) {
    return { ok: false, error: 'invalid_input', message: `Keep the founding description to ${maxForumDescriptionLength} characters.` }
  }

  const result = await repository.addForum({
    id: crypto.randomUUID(),
    name,
    ...(description ? { description } : {}),
    createdBy: { did: account.did, handle: account.handle },
  })
  return result.ok
    ? result
    : { ok: false, error: 'name_taken', forum: result.forum, message: 'A forum with this name already exists.' }
}
