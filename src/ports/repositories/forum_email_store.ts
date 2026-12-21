import type { ForumEmailDelivery, ForumEmailRejoin, ForumSubscription } from '../../domain/forum_email.ts'

interface ForumEmailReader {
  subscription(id: string): ForumSubscription | null
  rejoin(id: string): ForumEmailRejoin | null
}

export interface ForumEmailTransaction extends ForumEmailReader {
  latestSubscription(forumId: string, email: string): ForumSubscription | null
  hasPendingRejoin(forumId: string, email: string, at: string): boolean
  isSuppressed(email: string): boolean
  digestHistory(forumId: string, email: string): readonly ForumEmailDelivery[]
  delivery(key: string): ForumEmailDelivery | null
  deliveryByProviderId(providerMessageId: string): ForumEmailDelivery | null
  saveSubscription(subscription: ForumSubscription): void
  saveRejoin(rejoin: ForumEmailRejoin): void
  saveDelivery(delivery: ForumEmailDelivery): void
  suppress(email: string): void
  recordFeedbackId(id: string): boolean
  deferForQuota(until: string): void
}

export interface ForumEmailStore extends ForumEmailReader {
  quotaDeferredUntil(): string | undefined
  activeSubscriptions(): readonly ForumSubscription[]
  dueDeliveries(at: string): readonly ForumEmailDelivery[]
  transaction<T>(write: (transaction: ForumEmailTransaction) => T): T
  close(): void
}
