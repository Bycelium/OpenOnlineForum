export interface ForumEmailMessage {
  readonly kind: 'digest' | 'rejoin'
  readonly key: string
  readonly from: string
  readonly to: string
  readonly subject: string
  readonly text: string
  readonly html: string
  readonly replyTo: string
  readonly oneClickUnsubscribeUrl?: string
  readonly listId?: string
}

export const dayMilliseconds = 24 * 60 * 60 * 1000

export interface ForumEmailSignup {
  readonly forumId: string
  readonly forumName: string
  readonly email: string
  readonly submittedAt: string
  readonly wordingVersion: string
  readonly deliveryContext?: string
}

export interface ForumSubscription extends ForumEmailSignup {
  readonly id: string
  readonly activatedAt: string
  readonly stoppedAt?: string
}

export interface ForumEmailRejoin extends ForumEmailSignup {
  readonly id: string
  readonly expiresAt: string
  readonly confirmedAt?: string
}

export interface ForumEmailDelivery {
  readonly message: ForumEmailMessage
  readonly forumId: string
  readonly subscriptionOrRejoinId: string
  readonly deliveryContext?: string
  readonly sessionIds: readonly string[]
  readonly status: 'ready' | 'retry' | 'replay' | 'held' | 'accepted' | 'rejected' | 'cancelled'
  readonly nextAttemptAt: string
  readonly attempts: number
  readonly firstAttemptAt?: string
  readonly acceptedAt?: string
  readonly rejectedAt?: string
  readonly providerMessageId?: string
}
