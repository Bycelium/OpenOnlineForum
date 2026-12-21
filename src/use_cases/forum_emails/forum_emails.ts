import { dayMilliseconds, type ForumEmailRejoin, type ForumEmailSignup } from '../../domain/forum_email.ts'
import { createForumEmailWorker, type ForumEmailWorkerOptions } from '../send_forum_digest/send_forum_digest.ts'
import { prepareForumRejoin } from './compose.ts'

export function createForumEmails(options: Omit<ForumEmailWorkerOptions, 'now'> & { readonly now?: () => Date }) {
  const { store, now = () => new Date() } = options

  function pendingRejoin(rejoin: ForumEmailRejoin | null, at: string): rejoin is ForumEmailRejoin {
    return rejoin !== null && rejoin.confirmedAt === undefined && at < rejoin.expiresAt
  }

  return {
    ...createForumEmailWorker({ ...options, now }),
    async subscribe(signup: ForumEmailSignup): Promise<void> {
      store.transaction(transaction => {
        const { forumId, email, submittedAt } = signup
        if (transaction.isSuppressed(email)) return

        const latest = transaction.latestSubscription(forumId, email)
        if (!latest) {
          transaction.saveSubscription({ ...signup, id: crypto.randomUUID(), activatedAt: submittedAt })
          return
        }

        if (!latest.stoppedAt || transaction.hasPendingRejoin(forumId, email, submittedAt)) return

        // The demo's capture remains tied to the browser that owned the stopped subscription.
        const rejoin = {
          ...signup,
          id: crypto.randomUUID(),
          expiresAt: new Date(Date.parse(submittedAt) + dayMilliseconds).toISOString(),
          deliveryContext: latest.deliveryContext,
        }
        transaction.saveRejoin(rejoin)
        transaction.saveDelivery(prepareForumRejoin(options, rejoin))
      })
    },
    readUnsubscribeInfo(token: string) {
      const subscription = store.subscription(token)
      return subscription && { forumName: subscription.forumName, unsubscribed: subscription.stoppedAt !== undefined }
    },
    unsubscribe(token: string) {
      return store.transaction(transaction => {
        const subscription = transaction.subscription(token)
        if (!subscription) return null
        if (!subscription.stoppedAt) transaction.saveSubscription({ ...subscription, stoppedAt: now().toISOString() })
        return { forumName: subscription.forumName, unsubscribed: true }
      })
    },
    readRejoinInfo(token: string) {
      const rejoin = store.rejoin(token)
      return pendingRejoin(rejoin, now().toISOString()) ? { forumName: rejoin.forumName } : null
    },
    confirmRejoin(token: string) {
      const at = now().toISOString()
      return store.transaction(transaction => {
        const rejoin = transaction.rejoin(token)
        if (!pendingRejoin(rejoin, at) || transaction.isSuppressed(rejoin.email)) return null

        const { forumId, forumName, email, submittedAt, wordingVersion, deliveryContext } = rejoin
        transaction.saveRejoin({ ...rejoin, confirmedAt: at })
        transaction.saveSubscription({
          id: crypto.randomUUID(), forumId, forumName, email, submittedAt, activatedAt: at, wordingVersion, deliveryContext,
        })
        return { forumName }
      })
    },
  }
}
