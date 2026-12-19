import type { Identity } from '../../domain/identity.ts'
import type { Talk } from '../../domain/talk.ts'
import type { ForumRepository } from '../../ports/forum_repository.ts'
import type { Result } from '../result.ts'

export const maxProposalTitleLength = 160
export const maxProposalAbstractLength = 4_000

export interface ProposeTalkInput {
  title: string
  abstract: string
}

export async function proposeTalk(
  repository: ForumRepository,
  identity: Identity | null,
  forumId: string,
  input: ProposeTalkInput,
  now: () => Date = () => new Date(),
): Promise<Result<Talk>> {
  if (!identity) {
    return { ok: false, error: 'sign_in_required', message: 'Sign in to publish a proposal.' }
  }
  if (!await repository.findForum(forumId)) {
    return { ok: false, error: 'not_found', message: 'The requested forum could not be opened.' }
  }

  const title = input.title.trim()
  if (!title || title.length > maxProposalTitleLength) {
    return { ok: false, error: 'invalid_input', message: `Enter a title of 1 to ${maxProposalTitleLength} characters.` }
  }
  const abstract = input.abstract.trim()
  if (!abstract || abstract.length > maxProposalAbstractLength) {
    return { ok: false, error: 'invalid_input', message: `Enter an abstract of 1 to ${maxProposalAbstractLength} characters.` }
  }
  const proposal = await repository.addProposal({
    id: crypto.randomUUID(),
    forumId,
    title,
    abstract,
    format: 'talk',
    author: { did: identity.did, handle: identity.handle },
    publishedAt: now().toISOString(),
  })
  return { ok: true, value: proposal }
}
