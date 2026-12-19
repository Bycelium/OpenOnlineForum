import type { Identity } from '../../domain/identity.ts'
import { sessionFormats, type SessionProposal } from '../../domain/session_proposal.ts'
import type { ForumRepository } from '../../ports/forum_repository.ts'
import type { Result } from '../../result.ts'

export const maxProposalTitleLength = 160
export const maxProposalAbstractLength = 4_000

export interface ProposeSessionInput {
  title: string
  abstract: string
  format: string
  speakerCredits?: string
}

export async function proposeSession(
  repository: ForumRepository,
  identity: Identity | null,
  forumId: string,
  input: ProposeSessionInput,
): Promise<Result<SessionProposal>> {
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
  const requestedFormat = input.format.trim()
  const format = sessionFormats.find(value => value === requestedFormat)
  if (!format) {
    return { ok: false, error: 'invalid_input', message: 'Choose a supported session format.' }
  }
  if (input.speakerCredits && /[\r\n\u2028\u2029]/.test(input.speakerCredits)) {
    return { ok: false, error: 'invalid_input', message: 'Enter speaker credits on one line.' }
  }
  const speakerCredits = input.speakerCredits?.trim()

  const proposal: SessionProposal = {
    id: crypto.randomUUID(),
    forumId,
    title,
    abstract,
    format,
    ...(speakerCredits ? { speakerCredits } : {}),
    author: { did: identity.did, handle: identity.handle },
  }
  await repository.addProposal(proposal)
  return { ok: true, value: proposal }
}
