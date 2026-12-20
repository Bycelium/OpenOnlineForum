import type { Session } from '../../domain/session.ts'

export interface ProposalRepository {
  /** Saves with a permanent slug unique within the forum. */
  addProposal(proposal: Omit<Session, 'slug'>): Promise<Session>
}
