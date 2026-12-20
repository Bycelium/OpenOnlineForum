import { randomUUID } from 'node:crypto'
import type { ForumNewsletter, ForumNewsletterSignup, ForumProposalAnnouncement } from '../src/ports/forum_newsletter.ts'
import { unsubscribePath } from './newsletter_paths.ts'

export interface DemoInboxMessage {
  from: string
  forumName: string
  proposalTitle: string
  authorHandle: string
  proposalPath: string
  unsubscribePath: string
  footer: string
}

interface DemoSubscription {
  signup: ForumNewsletterSignup
  browserId: string
  token: string
  stoppedAt?: string
}

export function createDemoNewsletterProvider() {
  const subscriptionsByForum = new Map<string, Map<string, DemoSubscription>>()
  const subscriptionsByToken = new Map<string, DemoSubscription>()
  const inboxes = new Map<string, DemoInboxMessage[]>()
  const publishedProposals = new Set<string>()

  function forBrowser(getBrowserId: () => string): Pick<ForumNewsletter, 'subscribe'> {
    return {
      async subscribe(signup) {
        const browserId = getBrowserId()
        let subscriptions = subscriptionsByForum.get(signup.forumId)
        if (!subscriptions) {
          subscriptions = new Map()
          subscriptionsByForum.set(signup.forumId, subscriptions)
        }
        const existing = subscriptions.get(signup.email)
        if (existing && existing.stoppedAt === undefined) return

        const token = randomUUID()
        const subscription = { signup, browserId, token }
        subscriptions.set(signup.email, subscription)
        subscriptionsByToken.set(token, subscription)
      },
    }
  }

  async function publishProposal(announcement: ForumProposalAnnouncement): Promise<void> {
    if (publishedProposals.has(announcement.proposalId)) return
    publishedProposals.add(announcement.proposalId)
    const subscriptions = subscriptionsByForum.get(announcement.forumId)
    if (!subscriptions) return

    for (const { signup, token, browserId, stoppedAt } of subscriptions.values()) {
      if (stoppedAt !== undefined || signup.submittedAt > announcement.publishedAt) continue
      const messages = inboxes.get(browserId)
      if (!messages) continue
      messages.unshift({
        from: 'Open Online Forums',
        forumName: announcement.forumName,
        proposalTitle: announcement.proposalTitle,
        authorHandle: announcement.authorHandle,
        proposalPath: announcement.proposalPath,
        unsubscribePath: unsubscribePath(token),
        footer: [
          `You received this email because this address is subscribed to ${announcement.forumName}.`,
          'updates@example.org',
          'Open Online Forums Demo, 100 Example Avenue, Example City, EX 00000',
        ].join('\n'),
      })
    }
  }

  function readUnsubscribeInfo(token: string) {
    const subscription = subscriptionsByToken.get(token)
    return subscription ? { forumName: subscription.signup.forumName, unsubscribed: subscription.stoppedAt !== undefined } : null
  }

  function unsubscribe(token: string, stoppedAt: string) {
    const subscription = subscriptionsByToken.get(token)
    if (!subscription) return null
    subscription.stoppedAt ??= stoppedAt
    return { forumName: subscription.signup.forumName, unsubscribed: true }
  }

  return {
    forBrowser,
    publishProposal,
    readUnsubscribeInfo,
    unsubscribe,
    addBrowser() {
      const browserId = randomUUID()
      inboxes.set(browserId, [])
      return browserId
    },
    hasBrowser(browserId: string) {
      return inboxes.has(browserId)
    },
    inbox(browserId: string | undefined): readonly DemoInboxMessage[] {
      return (browserId && inboxes.get(browserId)) || []
    },
  }
}
