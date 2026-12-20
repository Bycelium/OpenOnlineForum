export interface ForumNewsletterSignup {
  readonly forumId: string
  readonly forumName: string
  readonly email: string
  readonly submittedAt: string
  readonly wordingVersion: string
}

export interface ForumSessionAnnouncement {
  readonly forumId: string
  readonly sessionId: string
  readonly forumName: string
  readonly sessionTitle: string
  readonly authorHandle: string
  readonly publishedAt: string
  readonly sessionPath: string
}

export interface ForumNewsletter {
  /** Records the signup. An address already subscribed to the forum keeps its active subscription. */
  subscribe(signup: ForumNewsletterSignup): Promise<void>
  /** Accepts a saved session for delivery to eligible subscribers. The provider manages delivery and retries. */
  publishSession(announcement: ForumSessionAnnouncement): Promise<void>
}
