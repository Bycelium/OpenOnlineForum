import { proposalPath } from '../../app/paths.ts'
import type { Identity } from '../../domain/identity.ts'
import type { Talk } from '../../domain/talk.ts'
import type { ForumNewsletter } from '../../ports/forum_newsletter.ts'
import type { ForumRepository } from '../../ports/forum_repository.ts'
import type { Result } from '../result.ts'

export const maxProposalTitleLength = 160
export const maxProposalAbstractLength = 4_000

export interface ProposeTalkInput {
  title: string
  abstract: string
}

type ProposeTalkResult =
  | Extract<Result<Talk>, { ok: false }>
  | { ok: true; value: Talk; newsletter: 'accepted' | 'failed' }

export async function proposeTalk(
  repository: ForumRepository,
  newsletter: Pick<ForumNewsletter, 'publishProposal'>,
  identity: Identity | null,
  forumId: string,
  input: ProposeTalkInput,
  now: () => Date = () => new Date(),
): Promise<ProposeTalkResult> {
  if (!identity) {
    return { ok: false, error: 'sign_in_required', message: 'Sign in to publish a proposal.' }
  }
  const forum = await repository.findForum(forumId)
  if (!forum) {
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
  try {
    await newsletter.publishProposal({
      forumId: forum.id,
      proposalId: proposal.id,
      forumName: forum.name,
      proposalTitle: proposal.title,
      authorHandle: proposal.author.handle,
      publishedAt: proposal.publishedAt,
      proposalPath: proposalPath(forum.slug, proposal.slug),
    })
    return { ok: true, value: proposal, newsletter: 'accepted' }
  } catch {
    return { ok: true, value: proposal, newsletter: 'failed' }
  }
}
