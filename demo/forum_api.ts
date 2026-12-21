import { setImmediate as afterResponse } from 'node:timers/promises'
import { createForumApi as createSharedForumApi, type ForumApiOptions } from '../server/forum_api.ts'
import { readCookie, readJsonObject, RequestError, sendJson } from '../server/http.ts'
import { createForumEmailStore } from '../src/adapters/persistence/forum_emails/index.ts'
import { createInMemoryPersistence } from '../src/adapters/persistence/in_memory/index.ts'
import { normalizeDeliveryEmail } from '../src/domain/delivery_email.ts'
import type { ForumEmailSender } from '../src/ports/forum_email_delivery.ts'
import { createForumEmails } from '../src/use_cases/forum_emails/forum_emails.ts'
import { demoAccounts, offlineDemoAccounts, type DemoAccounts } from './demo_accounts.ts'
import { createDemoInbox } from './demo_email_inbox.ts'
import { seedDemoForums } from './seed_forums.ts'

const inboxCookie = 'open_online_forum_inbox'
const inboxCookieAttributes = 'Path=/api; HttpOnly; SameSite=Strict'
const demoInboxApiPath = '/demo/inbox'
const advanceDayPath = '/demo/advance-day'

interface DemoDelivery {
  sendPending(): Promise<void>
  advanceDeliveryDay(): Promise<void>
}

interface DemoMailOptions {
  recipient: string
  sender: ForumEmailSender
  from: string
  replyTo: string
  postalAddress: string
  onReady(delivery: DemoDelivery): void
}

interface DemoForumApiOptions extends Pick<ForumApiOptions, 'now' | 'origin' | 'atproto'> {
  persistence?: ForumApiOptions['persistence']
  accounts?: DemoAccounts
  seed?: boolean
  mail?: DemoMailOptions
}

export function createForumApi({
  now: realTime = () => new Date(),
  origin,
  atproto,
  persistence = createInMemoryPersistence(),
  accounts = offlineDemoAccounts,
  seed = true,
  mail,
}: DemoForumApiOptions) {
  const recipient = mail && normalizeDeliveryEmail(mail.recipient)
  if (mail && !recipient) throw new Error('Configure a valid demo test mailbox.')

  let advancedTime: number | undefined
  let lastTime = -Infinity
  const now = () => {
    lastTime = Math.max(advancedTime ?? realTime().getTime(), lastTime + 1)
    return new Date(lastTime)
  }

  const capture = createDemoInbox()
  const store = createForumEmailStore()
  const emails = createForumEmails({
    store, forumQueries: persistence.forumQueries, sessionQueries: persistence.sessionQueries, origin, now,
    sender: mail?.sender ?? capture.sender,
    from: mail?.from ?? 'Open Online Forums <updates@example.org>',
    replyTo: mail?.replyTo ?? 'updates@example.org',
    postalAddress: mail?.postalAddress ?? 'Open Online Forums Demo, 100 Example Avenue, Example City, EX 00000',
  })
  const ready = seed ? seedDemoForums(persistence.forums, persistence.sessions, accounts) : undefined

  let delivery = Promise.resolve()
  function send(advanceDay: boolean) {
    const run = delivery.then(async () => {
      await ready
      if (advanceDay) {
        const current = now()
        const next = new Date(current)
        next.setUTCHours(16, 0, 0, 0)
        if (next <= current) next.setUTCDate(next.getUTCDate() + 1)
        advancedTime = next.getTime()
      } else {
        await afterResponse()
      }
      await emails.run()
    })
    delivery = run.catch(() => { console.error('The demo could not run forum email delivery.') })
    return run
  }

  const controls = {
    sendPending: () => send(false),
    advanceDeliveryDay: () => send(true),
  }

  const api = createSharedForumApi({
    origin, atproto, persistence, now, ready,
    mail: {
      emails: {
        ...emails,
        async subscribe(signup) {
          if (recipient && signup.email !== recipient) return
          await emails.subscribe(signup)
          if (!mail) void controls.sendPending().catch(() => {})
        },
      },
      wordingVersion: mail ? 'forum-digests-local-mail-v1' : 'forum-digests-demo-v1',
      getSignupContext: mail ? undefined : (request, response) => {
        const existing = readCookie(request, inboxCookie)
        if (existing && capture.hasBrowser(existing)) return existing
        const browserId = capture.addBrowser()
        response.setHeader('Set-Cookie', `${inboxCookie}=${browserId}; ${inboxCookieAttributes}`)
        return browserId
      },
    },
    async extraRoute({ request, response, path, signIn }) {
      if (request.method === 'GET' && path === demoInboxApiPath && !mail) {
        sendJson(response, 200, capture.inbox(readCookie(request, inboxCookie)))
        return true
      }
      if (request.method === 'POST' && path === '/sign-in') {
        const input = await readJsonObject(request)
        const selected = demoAccounts.find(choice => choice.id === input.account)
        if (!selected) throw new RequestError(400, 'Choose a demo account.')
        const account = accounts[selected.id]
        signIn(account)
        sendJson(response, 200, account)
        return true
      }
      if (request.method === 'POST' && path === advanceDayPath && !mail) {
        request.resume()
        await controls.advanceDeliveryDay()
        sendJson(response, 200, null)
        return true
      }
      return false
    },
  })

  mail?.onReady(controls)
  return Object.assign(api, {
    async close() {
      await delivery
      store.close()
    },
  })
}
