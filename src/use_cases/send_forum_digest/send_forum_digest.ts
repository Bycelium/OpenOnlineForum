import { dayMilliseconds, type ForumEmailDelivery, type ForumSubscription } from '../../domain/forum_email.ts'
import type { ForumEmailFeedback, ForumEmailOutcome, ForumEmailSender } from '../../ports/forum_email_delivery.ts'
import type { ForumQueries, ForumView } from '../../ports/queries/forum_queries.ts'
import type { SessionQueries, SessionSummary } from '../../ports/queries/session_queries.ts'
import type { ForumEmailStore, ForumEmailTransaction } from '../../ports/repositories/forum_email_store.ts'
import { prepareForumDigest, type ForumEmailSettings } from '../forum_emails/compose.ts'

export interface ForumEmailWorkerOptions extends ForumEmailSettings {
  readonly store: ForumEmailStore
  readonly forumQueries: Pick<ForumQueries, 'listForums'>
  readonly sessionQueries: Pick<SessionQueries, 'listSessions'>
  readonly sender: ForumEmailSender
  readonly now: () => Date
  readonly onHeld?: () => void
  readonly onRejected?: () => void
}

export function scheduledDigestCutoff(at: Date): number {
  const cutoff = new Date(at)
  cutoff.setUTCHours(16, 0, 0, 0)
  return cutoff.getTime() - (cutoff.getTime() > at.getTime() ? dayMilliseconds : 0)
}

function retryAt(at: string, attempts: number): string {
  const minutes = Math.min(60, 2 ** (attempts - 1))
  return new Date(Date.parse(at) + minutes * 60_000).toISOString()
}

function acceptsOn(history: readonly ForumEmailDelivery[], at: string): boolean {
  return history.some(delivery => delivery.acceptedAt?.slice(0, 10) === at.slice(0, 10))
}

function mayPrepare(history: readonly ForumEmailDelivery[], at: string): boolean {
  return !acceptsOn(history, at) && !history.some(delivery =>
    delivery.status === 'ready' || delivery.status === 'retry' || delivery.status === 'replay' || delivery.status === 'held'
    || delivery.rejectedAt?.slice(0, 10) === at.slice(0, 10))
}

function eligibleSessions(
  subscription: ForumSubscription,
  history: readonly ForumEmailDelivery[],
  sessions: readonly SessionSummary[],
  at: string,
): readonly SessionSummary[] {
  const cutoff = scheduledDigestCutoff(new Date(at))
  const alreadySent = new Set(history.filter(delivery => delivery.status === 'accepted').flatMap(delivery => delivery.sessionIds))
  const activation = Date.parse(subscription.activatedAt)
  return sessions.filter(session => {
    const published = Date.parse(session.publishedAt)
    // A publication tied with activation has no evidence that the subscription was active first.
    return published > activation && published <= cutoff && !alreadySent.has(session.id)
  })
}

function maySend(transaction: ForumEmailTransaction, delivery: ForumEmailDelivery, at: string): boolean {
  if (transaction.isSuppressed(delivery.message.to)) return false

  if (delivery.message.kind === 'rejoin') {
    const rejoin = transaction.rejoin(delivery.subscriptionOrRejoinId)
    return Boolean(rejoin && !rejoin.confirmedAt && at < rejoin.expiresAt)
  }

  const subscription = transaction.subscription(delivery.subscriptionOrRejoinId)
  return Boolean(subscription && !subscription.stoppedAt
    && !acceptsOn(transaction.digestHistory(delivery.forumId, delivery.message.to), at))
}

function accept(
  delivery: ForumEmailDelivery,
  at: string,
  providerMessageId: string,
): ForumEmailDelivery {
  return { ...delivery, status: 'accepted', providerMessageId, acceptedAt: at }
}

export function createForumEmailWorker(options: ForumEmailWorkerOptions) {
  const { store, now, sender, forumQueries, sessionQueries, onHeld, onRejected } = options
  let running = false

  function prepare(subscription: ForumSubscription, forum: ForumView, sessions: readonly SessionSummary[], at: string) {
    return store.transaction(transaction => {
      const history = preparationHistory(transaction, subscription, at)
      if (!history) return
      const eligible = eligibleSessions(subscription, history, sessions, at)
      if (!eligible.length) return

      const delivery = prepareForumDigest(options, subscription, forum, eligible, at)
      transaction.saveDelivery(delivery)
    })
  }

  function preparationHistory(transaction: ForumEmailTransaction, subscription: ForumSubscription, at: string) {
    const current = transaction.subscription(subscription.id)
    if (!current || current.stoppedAt || transaction.isSuppressed(subscription.email)) return null
    const history = transaction.digestHistory(subscription.forumId, subscription.email)
    return mayPrepare(history, at) ? history : null
  }

  function claim(key: string, sessions: readonly SessionSummary[] | null, at: string) {
    return store.transaction(transaction => {
      const previous = transaction.delivery(key)
      if (!previous || previous.nextAttemptAt > at
        || !['ready', 'retry', 'replay'].includes(previous.status)) return null

      if (previous.status === 'replay' && Date.parse(at) - Date.parse(previous.firstAttemptAt!) >= dayMilliseconds) {
        transaction.saveDelivery({ ...previous, status: 'held' })
        return 'held'
      }

      if (!maySend(transaction, previous, at)) {
        const status = previous.status === 'replay' ? 'held' : 'cancelled'
        transaction.saveDelivery({ ...previous, status })
        return status === 'held' ? 'held' : null
      }

      if (previous.message.kind === 'digest') {
        if (!sessions) return null
        const subscription = transaction.subscription(previous.subscriptionOrRejoinId)!
        const history = transaction.digestHistory(previous.forumId, previous.message.to)
        const eligibleIds = new Set(eligibleSessions(subscription, history, sessions, at).map(session => session.id))
        if (!previous.sessionIds.every(id => eligibleIds.has(id))) return null
      }

      // Persist a replayable attempt before sending so restart can recover a missing outcome.
      const current = {
        ...previous,
        status: 'replay' as const,
        attempts: previous.attempts + 1,
        firstAttemptAt: previous.firstAttemptAt ?? at,
        nextAttemptAt: retryAt(at, previous.attempts + 1),
      }
      transaction.saveDelivery(current)
      return { previous, current }
    })
  }

  function finish(
    previous: ForumEmailDelivery,
    attempt: ForumEmailDelivery,
    outcome: ForumEmailOutcome,
    at: string,
  ): 'held' | 'rejected' | undefined {
    return store.transaction(transaction => {
      const current = transaction.delivery(attempt.message.key)
      if (!current || current.status === 'accepted') return

      if (outcome.status === 'accepted') {
        transaction.saveDelivery(accept(current, at, outcome.providerMessageId))
        return
      }
      if (current.nextAttemptAt !== attempt.nextAttemptAt || current.status !== 'replay') return

      switch (outcome.status) {
        case 'unknown':
          return
        case 'held':
          transaction.saveDelivery({ ...current, status: 'held' })
          return 'held'
        case 'temporary':
          transaction.saveDelivery({ ...current, status: previous.status === 'replay' ? 'replay' : 'retry' })
          return
        case 'quota': {
          const until = new Date(Date.parse(at) + 60 * 60_000).toISOString()
          transaction.deferForQuota(until)
          transaction.saveDelivery({ ...previous, nextAttemptAt: until })
          return
        }
        case 'rejected':
          if (previous.status === 'replay') {
            transaction.saveDelivery({ ...current, status: 'held' })
            return 'held'
          }
          transaction.saveDelivery({ ...current, status: 'rejected', rejectedAt: at })
          return 'rejected'
      }
    })
  }

  async function handOff(delivery: ForumEmailDelivery, sessions: readonly SessionSummary[] | null): Promise<boolean> {
    const attempt = claim(delivery.message.key, sessions, now().toISOString())
    if (attempt === 'held') onHeld?.()
    if (!attempt || attempt === 'held') return true

    const { previous, current } = attempt
    let outcome: ForumEmailOutcome
    try {
      outcome = await sender.send(current.message, current.deliveryContext)
    } catch {
      outcome = { status: 'unknown' }
    }
    const result = finish(previous, current, outcome, now().toISOString())
    if (result === 'held') onHeld?.()
    if (result === 'rejected') onRejected?.()
    return outcome.status !== 'quota'
  }

  return {
    async run({ prepareDigests = true, signal }: { prepareDigests?: boolean; signal?: AbortSignal } = {}): Promise<void> {
      if (running) return
      const quota = store.quotaDeferredUntil()
      if (quota && now().toISOString() < quota) return
      running = true
      try {
        const checkShutdown = () => signal?.throwIfAborted()
        checkShutdown()
        const sessionsByForum = new Map<string, readonly SessionSummary[] | null>()
        async function sessionsIn(forumId: string) {
          if (!sessionsByForum.has(forumId)) sessionsByForum.set(forumId, await sessionQueries.listSessions(forumId))
          return sessionsByForum.get(forumId)!
        }

        if (prepareDigests) {
          const at = now().toISOString()
          const subscriptions = store.transaction(transaction => store.activeSubscriptions()
            .filter(subscription => preparationHistory(transaction, subscription, at)))

          if (subscriptions.length) {
            const forums = new Map((await forumQueries.listForums()).map(forum => [forum.id, forum]))
            for (const subscription of subscriptions) {
              const forum = forums.get(subscription.forumId)
              if (!forum) continue
              const sessions = await sessionsIn(forum.id)
              checkShutdown()
              if (!sessions?.length) continue
              prepare(subscription, forum, sessions, now().toISOString())
            }
          }
        }

        for (const delivery of store.dueDeliveries(now().toISOString())) {
          const sessions = delivery.message.kind === 'digest' ? await sessionsIn(delivery.forumId) : null
          checkShutdown()
          if (!await handOff(delivery, sessions)) return
        }
      } finally {
        running = false
      }
    },
    recordFeedback(feedback: ForumEmailFeedback) {
      store.transaction(transaction => {
        const delivery = (feedback.key && transaction.delivery(feedback.key))
          || transaction.deliveryByProviderId(feedback.providerMessageId)
        if (!delivery || !transaction.recordFeedbackId(feedback.id)) return

        if (delivery.status !== 'accepted' || feedback.acceptedAt) {
          const acceptedAt = feedback.acceptedAt ?? now().toISOString()
          transaction.saveDelivery(accept(delivery, acceptedAt, feedback.providerMessageId))
        }
        if (feedback.kind !== 'accepted') transaction.suppress(delivery.message.to)
      })
    },
  }
}
