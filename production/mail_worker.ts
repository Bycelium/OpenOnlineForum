import { setTimeout } from 'node:timers/promises'
import type { ForumEmailStore } from '../src/ports/repositories/forum_email_store.ts'
import type { createForumEmails } from '../src/use_cases/forum_emails/forum_emails.ts'
import { scheduledDigestCutoff } from '../src/use_cases/send_forum_digest/send_forum_digest.ts'

interface HostedMailWorkerOptions {
  readonly emails: Pick<ReturnType<typeof createForumEmails>, 'run'>
  readonly store: Pick<ForumEmailStore, 'quotaDeferredUntil'>
  readonly signal: AbortSignal
  readonly now?: () => Date
  readonly pause?: (signal: AbortSignal) => Promise<void>
  readonly onFailure: () => void
}

const pollMilliseconds = 60_000

async function waitForPoll(signal: AbortSignal): Promise<void> {
  await setTimeout(pollMilliseconds, undefined, { signal, ref: false })
}

export async function runHostedMailWorker({
  emails, store, signal, now = () => new Date(), pause = waitForPoll, onFailure,
}: HostedMailWorkerOptions): Promise<void> {
  let lastPreparedCutoff: number | undefined

  while (!signal.aborted) {
    try {
      const at = now()
      const quotaDeferredUntil = store.quotaDeferredUntil()
      if (!quotaDeferredUntil || at.toISOString() >= quotaDeferredUntil) {
        const cutoff = scheduledDigestCutoff(at)
        await emails.run({ prepareDigests: cutoff !== lastPreparedCutoff, signal })
        lastPreparedCutoff = cutoff
      }
    } catch {
      if (!signal.aborted) onFailure()
    }

    try {
      await pause(signal)
    } catch (error) {
      if (!signal.aborted) throw error
    }
  }
}
