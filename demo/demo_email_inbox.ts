import { randomUUID } from 'node:crypto'
import type { ForumEmailMessage, ForumEmailSender } from '../src/ports/forum_email_delivery.ts'

export function createDemoInbox() {
  type CapturedMessage = Pick<ForumEmailMessage, 'kind' | 'from' | 'subject' | 'text' | 'html' | 'oneClickUnsubscribeUrl'>
  const inboxes = new Map<string, CapturedMessage[]>()
  const sender: ForumEmailSender = {
    async send({ key, kind, from, subject, text, html, oneClickUnsubscribeUrl }, context) {
      if (context) inboxes.get(context)?.unshift({ kind, from, subject, text, html, oneClickUnsubscribeUrl })
      return { status: 'accepted', providerMessageId: key }
    },
  }
  return {
    sender,
    addBrowser() {
      const browserId = randomUUID()
      inboxes.set(browserId, [])
      return browserId
    },
    hasBrowser(browserId: string) {
      return inboxes.has(browserId)
    },
    inbox(browserId: string | undefined): readonly CapturedMessage[] {
      return (browserId && inboxes.get(browserId)) || []
    },
  }
}
