import { createForumApi as createSharedForumApi, type ForumApiOptions } from '../server/forum_api.ts'
import { readCookie, readFormBody, readJsonObject, readString, RequestError, sendJson, sendResult } from '../server/http.ts'
import { parseForumSubscriptionApiPath } from '../client/api_paths.ts'
import { createInMemoryPersistence } from '../src/adapters/persistence/in_memory/index.ts'
import { subscribeToForumEmails } from '../src/use_cases/subscribe_to_forum_emails/subscribe_to_forum_emails.ts'
import { demoAccounts, offlineDemoAccounts, type DemoAccounts } from './demo_accounts.ts'
import { createDemoNewsletterProvider } from './demo_newsletter_provider.ts'
import { demoUnsubscribePath } from './newsletter_paths.ts'
import { seedDemoForums } from './seed_forums.ts'

const inboxCookie = 'open_online_forum_inbox'
const inboxCookieAttributes = 'Path=/api; HttpOnly; SameSite=Strict'
const demoInboxApiPath = '/demo/inbox'

interface DemoForumApiOptions extends Pick<ForumApiOptions, 'now' | 'origin' | 'atproto'> {
  persistence?: ForumApiOptions['persistence']
  accounts?: DemoAccounts
  seed?: boolean
}

export function createForumApi({
  now = () => new Date(),
  origin,
  atproto,
  persistence = createInMemoryPersistence(),
  accounts = offlineDemoAccounts,
  seed = true,
}: DemoForumApiOptions) {
  const newsletter = createDemoNewsletterProvider()
  const ready = seed ? seedDemoForums(persistence.forums, persistence.proposals, accounts) : undefined

  function sendUnsubscribeInfo(response: Parameters<typeof sendJson>[0], info: { forumName: string; unsubscribed: boolean } | null) {
    if (!info) return sendJson(response, 404, { message: 'This unsubscribe link could not be opened.' })
    return sendJson(response, 200, info)
  }

  return createSharedForumApi({
    origin, atproto, persistence, now, newsletter, ready,
    async extraRoute({ request, response, path, params, signIn }) {
      if (request.method === 'GET') {
        if (path === demoInboxApiPath) {
          sendJson(response, 200, newsletter.inbox(readCookie(request, inboxCookie)))
          return true
        }
        if (path === demoUnsubscribePath) {
          sendUnsubscribeInfo(response, newsletter.readUnsubscribeInfo(params.get('token') ?? ''))
          return true
        }
      }
      if (request.method === 'POST') {
        if (path === '/sign-in') {
          const input = await readJsonObject(request)
          const selected = demoAccounts.find(choice => choice.id === input.account)
          if (!selected) throw new RequestError(400, 'Choose a demo account.')
          const account = accounts[selected.id]
          signIn(account)
          sendJson(response, 200, account)
          return true
        }
        const forumId = parseForumSubscriptionApiPath(path)
        if (forumId) {
          const input = await readJsonObject(request)
          const provider = newsletter.forBrowser(() => {
            const existing = readCookie(request, inboxCookie)
            if (existing && newsletter.hasBrowser(existing)) return existing
            const browserId = newsletter.addBrowser()
            response.setHeader('Set-Cookie', `${inboxCookie}=${browserId}; ${inboxCookieAttributes}`)
            return browserId
          })
          sendResult(response, await subscribeToForumEmails(persistence.forums, provider, forumId, readString(input, 'email'), now))
          return true
        }
        if (path === demoUnsubscribePath) {
          const form = new URLSearchParams(await readFormBody(request, 'application/x-www-form-urlencoded', 'Send the unsubscribe action as a form.'))
          if (form.get('List-Unsubscribe') !== 'One-Click') throw new RequestError(400, 'Choose Unsubscribe to stop proposal emails.')
          sendUnsubscribeInfo(response, newsletter.unsubscribe(params.get('token') ?? '', now().toISOString()))
          return true
        }
      }
      return false
    },
  })
}
