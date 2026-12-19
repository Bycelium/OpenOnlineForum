export interface ForumNewsletterSignup {
  readonly forumId: string
  readonly forumName: string
  readonly email: string
  readonly submittedAt: string
  readonly wordingVersion: string
}

export interface ForumProposalAnnouncement {
  readonly forumId: string
  readonly proposalId: string
  readonly forumName: string
  readonly proposalTitle: string
  readonly authorHandle: string
  readonly publishedAt: string
  readonly proposalPath: string
}

export interface ForumNewsletter {
  /** Records the signup. An address already subscribed to the forum keeps its active subscription. */
  subscribe(signup: ForumNewsletterSignup): Promise<void>
  /** Accepts a saved proposal for delivery to eligible subscribers. The provider manages delivery and retries. */
  publishProposal(announcement: ForumProposalAnnouncement): Promise<void>
}
