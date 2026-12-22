import { forumOneClickApiPath, forumRejoinPath, forumUnsubscribePath } from '../../app/forum_email_paths.ts'
import { sessionPath } from '../../app/paths.ts'
import type { ForumEmailDelivery, ForumEmailRejoin, ForumSubscription } from '../../domain/forum_email.ts'
import type { ForumEmailMessage } from '../../ports/forum_email_delivery.ts'
import type { ForumView } from '../../ports/queries/forum_queries.ts'
import type { SessionSummary } from '../../ports/queries/session_queries.ts'
import { digestHtml, rejoinHtml } from './html.ts'

export interface ForumEmailSettings {
  readonly origin: string
  readonly from: string
  readonly replyTo: string
  readonly postalAddress: string
}

function tokenUrl(origin: string, path: string, token: string): string {
  const url = new URL(path, origin)
  url.searchParams.set('token', token)
  return url.href
}

function prepareDelivery(
  record: ForumSubscription | ForumEmailRejoin,
  message: Omit<ForumEmailMessage, 'key'>,
  at: string,
  sessionIds: readonly string[],
): ForumEmailDelivery {
  return {
    message: { ...message, key: crypto.randomUUID() },
    forumId: record.forumId,
    subscriptionOrRejoinId: record.id,
    deliveryContext: record.deliveryContext,
    sessionIds,
    status: 'ready',
    nextAttemptAt: at,
    attempts: 0,
  }
}

export function prepareForumDigest(
  settings: ForumEmailSettings,
  subscription: ForumSubscription,
  forum: ForumView,
  sessions: readonly SessionSummary[],
  at: string,
): ForumEmailDelivery {
  const { origin, from, replyTo, postalAddress } = settings
  const unsubscribe = tokenUrl(origin, forumUnsubscribePath, subscription.id)
  const subject = `New sessions in ${forum.name}`
  const why = `You received this email because you subscribed to updates from ${forum.name}.`
  const contact = `Reply to ${replyTo} with any questions.`
  const items = sessions.map(session => ({
    title: session.title,
    author: session.author.handle,
    url: new URL(sessionPath(forum.slug, session.slug), origin).href,
  }))
  return prepareDelivery(subscription, {
    kind: 'digest',
    to: subscription.email,
    from,
    subject,
    replyTo,
    listId: `<forum.${forum.id}.${new URL(origin).hostname}>`,
    oneClickUnsubscribeUrl: tokenUrl(origin, forumOneClickApiPath, subscription.id),
    text: [
      subject, ...items.map(({ title, author, url }) => `${title} by ${author}\n${url}`),
      why, contact, postalAddress, `Unsubscribe\n${unsubscribe}`,
    ].join('\n\n'),
    html: digestHtml({ forumName: forum.name, items, replyTo, postalAddress, unsubscribe }),
  }, at, sessions.map(session => session.id))
}

export function prepareForumRejoin(settings: ForumEmailSettings, rejoin: ForumEmailRejoin): ForumEmailDelivery {
  const { origin, from, replyTo, postalAddress } = settings
  const confirmation = tokenUrl(origin, forumRejoinPath, rejoin.id)
  const subject = `Confirm your subscription to ${rejoin.forumName}`
  const explanation = 'Confirm within 24 hours to receive daily digests again. You can ignore this email if you did not request it.'
  return prepareDelivery(rejoin, {
    kind: 'rejoin',
    to: rejoin.email,
    from,
    subject,
    replyTo,
    text: [subject, explanation, confirmation, postalAddress].join('\n\n'),
    html: rejoinHtml({ forumName: rejoin.forumName, confirmation, postalAddress }),
  }, rejoin.submittedAt, [])
}
