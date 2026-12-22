import { setImmediate as afterResponse } from 'node:timers/promises'
import { createForumApi as createSharedForumApi, type ForumApiOptions } from '../server/forum_api.ts'
import { readCookie, readJsonObject, RequestError, sendJson } from '../server/http.ts'
import { createForumEmailStore } from '../src/adapters/persistence/forum_emails/index.ts'
import { createInMemoryPersistence } from '../src/adapters/persistence/in_memory/index.ts'
import type { ForumEmailSender } from '../src/ports/forum_email_delivery.ts'
import { createForumEmails } from '../src/use_cases/forum_emails/forum_emails.ts'
import { demoAccounts, offlineDemoAccounts, type DemoAccounts } from './demo_accounts.ts'
import { createDemoInbox } from './demo_email_inbox.ts'
import { seedDemoForums } from './seed_forums.ts'

const inboxCookie = 'open_online_forum_inbox'
const inboxCookieAttributes = 'Path=/api; HttpOnly; SameSite=Strict'
const demoInboxApiPath = '/demo/inbox'
const advanceDayPath = '/demo/advance-day'

export const lettermintTestRecipient = 'ok@lettermint.dev'

interface DemoMailOptions {
  sender: ForumEmailSender
  from: string
  replyTo: string
  postalAddress: string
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
  let advancedTime: number | undefined
  let lastTime = -Infinity
  const now = () => {
    lastTime = Math.max(advancedTime ?? realTime().getTime(), lastTime + 1)
    return new Date(lastTime)
  }

  const capture = createDemoInbox()
  const store = createForumEmailStore()
  let attempts = 0
  let captures = 0
  const emails = createForumEmails({
    store, forumQueries: persistence.forumQueries, sessionQueries: persistence.sessionQueries, origin, now,
    sender: { async send(message, context) {
      attempts++
      if (!mail || message.to !== lettermintTestRecipient) {
        captures++
        return capture.sender.send(message, context)
      }
      const outcome = await mail.sender.send(message)
      // Back off this provider delivery without deferring the shared browser inbox queue.
      return outcome.status === 'quota' ? { status: 'temporary' } : outcome
    } },
    from: mail?.from ?? 'Open Online Forums <updates@example.org>',
    replyTo: mail?.replyTo ?? 'updates@example.org',
    postalAddress: mail?.postalAddress ?? 'Open Online Forums Demo, 100 Example Avenue, Example City, EX 00000',
  })
  const ready = seed ? seedDemoForums(persistence.forums, persistence.sessions, accounts) : undefined

  let delivery = Promise.resolve()
  function send(advanceDay: boolean) {
    const run = delivery.then(async () => {
      await ready
      const previousAttempts = attempts
      const previousCaptures = captures
      if (advanceDay) {
        const current = now()
        const next = new Date(current)
        next.setUTCHours(16, 0, 0, 0)
        if (next <= current) next.setUTCDate(next.getUTCDate() + 1)
        advancedTime = next.getTime()
      } else {
        await afterResponse()
      }
      await emails.run({ prepareDigests: advanceDay || !mail })
      return { attempts: attempts - previousAttempts, captures: captures - previousCaptures }
    })
    delivery = run.then(() => {}, () => { console.error('The demo could not run forum email delivery.') })
    return run
  }

  const api = createSharedForumApi({
    origin, atproto, persistence, now, ready,
    mail: {
      emails: {
        ...emails,
        async subscribe(signup) {
          await emails.subscribe(signup)
          void send(false).catch(() => {})
        },
      },
      wordingVersion: mail ? 'forum-digests-local-mail-v1' : 'forum-digests-demo-v1',
      getSignupContext: (request, response) => {
        const existing = readCookie(request, inboxCookie)
        if (existing && capture.hasBrowser(existing)) return existing
        const browserId = capture.addBrowser()
        response.setHeader('Set-Cookie', `${inboxCookie}=${browserId}; ${inboxCookieAttributes}`)
        return browserId
      },
    },
    async extraRoute({ request, response, path, signIn }) {
      if (request.method === 'GET' && path === demoInboxApiPath) {
        sendJson(response, 200, capture.inbox(readCookie(request, inboxCookie)))
        return true
      }
      if (request.method === 'POST' && path === '/sign-in') {
        const input = await readJsonObject(request)
        const selected = demoAccounts.find(choice => choice.id === input.account)
        if (!selected) throw new RequestError(400, 'Choose a demo account.')
        const account = accounts[selected.id]
        await signIn(account, input)
        sendJson(response, 200, account)
        return true
      }
      if (request.method === 'POST' && path === advanceDayPath) {
        request.resume()
        await send(true)
        sendJson(response, 200, null)
        return true
      }
      return false
    },
  })

  return Object.assign(api, {
    advanceDeliveryDay: () => send(true),
    async close() {
      await delivery
      store.close()
    },
  })
}
