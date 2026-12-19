import type { Forum } from '../../domain/forum.ts'
import type { Identity } from '../../domain/identity.ts'
import type { ForumRepository } from '../../ports/forum_repository.ts'
import type { Result } from '../../result.ts'

export const maxForumNameLength = 160
export const maxForumDescriptionLength = 500

export interface CreateForumInput {
  name: string
  description?: string
}

export async function createForum(
  repository: ForumRepository,
  identity: Identity | null,
  input: CreateForumInput,
): Promise<Result<Forum>> {
  if (!identity) {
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

  const forum: Forum = {
    id: crypto.randomUUID(),
    name,
    ...(description ? { description } : {}),
    createdBy: { did: identity.did, handle: identity.handle },
  }
  await repository.addForum(forum)
  return { ok: true, value: forum }
}
