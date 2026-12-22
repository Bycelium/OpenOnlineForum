import type { ForumEmailMessage } from '../domain/forum_email.ts'

export type { ForumEmailMessage } from '../domain/forum_email.ts'

export type ForumEmailOutcome =
  | { readonly status: 'accepted'; readonly providerMessageId: string }
  | { readonly status: 'temporary' | 'unknown' | 'held' | 'quota' | 'rejected' }

export interface ForumEmailSender {
  send(message: ForumEmailMessage, deliveryContext?: string): Promise<ForumEmailOutcome>
}

export interface ForumEmailFeedback {
  readonly id: string
  readonly kind: 'accepted' | 'hard_bounce' | 'complaint'
  readonly providerMessageId: string
  readonly key?: string
  /** Provider timestamp when the event records acceptance itself. */
  readonly acceptedAt?: string
}
