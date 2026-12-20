import { randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Connect } from 'vite'
import type { AtprotoAuthentication, AtprotoAuthenticationAttempt } from '../src/adapters/authentication/atproto/index.ts'
import { createInMemoryPersistence } from '../src/adapters/persistence/in_memory/index.ts'
import { createForumPath, parseProposeSessionPath, safeSignInReturnPath, signInReturnPath } from '../src/app/paths.ts'
import type { Account } from '../src/domain/account.ts'
import type { Persistence } from '../src/ports/persistence.ts'
import { browseForums } from '../src/use_cases/browse_forums/browse_forums.ts'
import { browseProposals } from '../src/use_cases/browse_proposals/browse_proposals.ts'
import { createForum, type CreateForumResult } from '../src/use_cases/create_forum/create_forum.ts'
import { proposeTalk } from '../src/use_cases/propose_talk/propose_talk.ts'
import { readProposal } from '../src/use_cases/read_proposal/read_proposal.ts'
import type { Result } from '../src/use_cases/result.ts'
import { subscribeToForumEmails } from '../src/use_cases/subscribe_to_forum_emails/subscribe_to_forum_emails.ts'
import { parseForumSubscriptionApiPath, parseProposalApiPath, parseProposalsApiPath } from './api_paths.ts'
import { demoAccounts, offlineDemoAccounts, type DemoAccounts } from './demo_accounts.ts'
import { createDemoNewsletterProvider } from './demo_newsletter_provider.ts'
import { demoUnsubscribePath } from './newsletter_paths.ts'
import { seedDemoForums } from './seed_forums.ts'

const inboxCookie = 'open_online_forum_inbox'
const demoInboxApiPath = '/demo/inbox'
const inboxCookieAttributes = 'Path=/api; HttpOnly; SameSite=Strict'
const sessionCookie = 'open_online_forum_session'
const authenticationCookieAttributes = 'Path=/api; HttpOnly; SameSite=Lax'
const atprotoBrowserCookie = 'open_online_forum_atproto_browser'
const authenticationLifetime = 10 * 60_000
const errorStatus = { sign_in_required: 401, not_found: 404, invalid_input: 400 }

interface ForumApiOptions {
  now?: () => Date
  origin: string
  atproto: AtprotoAuthentication
  persistence?: Persistence
  accounts?: DemoAccounts
  seed?: boolean
}

interface PendingAuthentication {
  readonly destination: string
  readonly timer: NodeJS.Timeout
  attempt?: AtprotoAuthenticationAttempt
}

export function createForumApi({
  now = () => new Date(),
  origin,
  atproto,
  persistence: { forums, proposals, forumQueries, proposalQueries } = createInMemoryPersistence(),
  accounts = offlineDemoAccounts,
  seed = true,
}: ForumApiOptions): Connect.NextHandleFunction {
  const newsletter = createDemoNewsletterProvider()
  const setup = seed ? seedDemoForums(forums, proposals, accounts) : undefined
  const sessions = new Map<string, Account>()
  const host = new URL(origin).host
  const pendingAuthentication = new Map<string, PendingAuthentication>()

  function createSession(response: ServerResponse, account: Account) {
    const token = randomUUID()
    sessions.set(token, account)
    response.appendHeader('Set-Cookie', `${sessionCookie}=${token}; ${authenticationCookieAttributes}`)
  }

  function ensureAtprotoBrowser(request: IncomingMessage, response: ServerResponse): string {
    const existing = readCookie(request, atprotoBrowserCookie)
    if (existing) return existing
    const browser = randomUUID()
    response.appendHeader('Set-Cookie', `${atprotoBrowserCookie}=${browser}; ${authenticationCookieAttributes}`)
    return browser
  }

  function clearPendingAuthentication(browser: string) {
    clearTimeout(pendingAuthentication.get(browser)?.timer)
    pendingAuthentication.delete(browser)
  }

  async function startAtproto(request: IncomingMessage, response: ServerResponse, activeAccount: () => Account | null) {
    const input = await readJsonObject(request)
    if (activeAccount()) throw new RequestError(409, 'Sign out before signing in with another account.')
    const handle = readString(input, 'handle')
    if (!handle.trim() || handle.length > 254) throw new RequestError(400, 'Enter your ATproto handle.')

    const browser = ensureAtprotoBrowser(request, response)
    const destination = safeSignInReturnPath(readOptionalString(input, 'returnTo') ?? null)
    clearPendingAuthentication(browser)
    const pending: PendingAuthentication = {
      destination,
      timer: setTimeout(() => pendingAuthentication.delete(browser), authenticationLifetime).unref(),
    }
    pendingAuthentication.set(browser, pending)

    try {
      pending.attempt = await atproto.begin(handle)
    } catch {
      if (pendingAuthentication.get(browser) === pending) clearPendingAuthentication(browser)
      throw new RequestError(400, 'Sign-in could not start. Check your ATproto handle and try again.')
    }
    if (pendingAuthentication.get(browser) !== pending) {
      throw new RequestError(409, 'This sign-in attempt ended. Try again.')
    }
    sendJson(response, 200, { authorizationUrl: pending.attempt.authorizationUrl.href })
  }

  async function finishAtproto(request: IncomingMessage, response: ServerResponse, params: URLSearchParams, activeAccount: () => Account | null) {
    const browser = readCookie(request, atprotoBrowserCookie)
    const pending = browser && pendingAuthentication.get(browser)
    const [state, duplicateState] = params.getAll('state')
    if (!browser || !pending || !pending.attempt || duplicateState !== undefined || state !== pending.attempt.callbackState) {
      return redirectSignInFailure(response, '/')
    }

    const { attempt, destination } = pending
    // Consume the callback before awaiting the provider. A new attempt or sign-out can still invalidate it.
    pending.attempt = undefined
    if (activeAccount()) {
      clearPendingAuthentication(browser)
      return redirectSignInFailure(response, destination)
    }

    let account: Account | null
    try {
      account = await attempt.complete(params)
    } catch {
      account = null
    }

    const isCurrent = pendingAuthentication.get(browser) === pending
    if (isCurrent) clearPendingAuthentication(browser)
    if (response.destroyed) return
    if (!isCurrent || !account || activeAccount()) return redirectSignInFailure(response, destination)
    createSession(response, account)
    redirect(response, destination)
  }

  function ensureInboxBrowser(request: IncomingMessage, response: ServerResponse): string {
    const existing = readCookie(request, inboxCookie)
    if (existing && newsletter.hasBrowser(existing)) return existing
    const browserId = newsletter.addBrowser()
    response.setHeader('Set-Cookie', `${inboxCookie}=${browserId}; ${inboxCookieAttributes}`)
    return browserId
  }

  async function respond(request: IncomingMessage, response: ServerResponse, path: string, query: string) {
    await setup
    const token = readCookie(request, sessionCookie)
    const activeAccount = () => (token ? sessions.get(token) : undefined) ?? null
    const proposalForumId = parseProposalsApiPath(path)
    const subscriptionForumId = parseForumSubscriptionApiPath(path)
    const params = new URLSearchParams(query)

    if (request.method === 'GET') {
      if (path === '/session') {
        ensureAtprotoBrowser(request, response)
        return sendJson(response, 200, activeAccount())
      }
      if (path === '/auth/callback') {
        return finishAtproto(request, response, params, activeAccount)
      }
      if (path === '/forums') {
        const name = params.get('name')
        if (name !== null) return sendJson(response, 200, await forumQueries.findForumByName(name))
        const slug = params.get('slug')
        if (slug !== null) return sendJson(response, 200, await forumQueries.findForumBySlug(slug))
        return sendJson(response, 200, await browseForums(forumQueries))
      }
      if (path === demoInboxApiPath) {
        return sendJson(response, 200, newsletter.inbox(readCookie(request, inboxCookie)))
      }
      if (path === demoUnsubscribePath) {
        const info = newsletter.readUnsubscribeInfo(params.get('token') ?? '')
        return sendUnsubscribeInfo(response, info)
      }

      const proposal = parseProposalApiPath(path)
      if (proposal) {
        const page = await readProposal(proposalQueries, proposal.forumId, proposal.proposalId)
        return page
          ? sendJson(response, 200, page)
          : sendJson(response, 404, { message: 'This proposal could not be opened.' })
      }

      if (proposalForumId) {
        const summaries = await browseProposals(proposalQueries, proposalForumId)
        return summaries
          ? sendJson(response, 200, summaries)
          : sendJson(response, 404, { message: 'The requested forum could not be opened.' })
      }
    }

    if (request.method === 'POST') {
      if (path === '/auth/start') {
        return startAtproto(request, response, activeAccount)
      }

      if (path === '/sign-in') {
        const input = await readJsonObject(request)
        const currentAccount = activeAccount()
        const selected = demoAccounts.find(choice => choice.id === input.account)
        if (!selected) throw new RequestError(400, 'Choose a demo account.')
        const account = accounts[selected.id]
        if (currentAccount && currentAccount.did !== account.did) {
          throw new RequestError(409, 'Sign out before signing in with another account.')
        }
        const browser = readCookie(request, atprotoBrowserCookie)
        if (browser) clearPendingAuthentication(browser)
        if (!currentAccount) createSession(response, account)
        return sendJson(response, 200, account)
      }

      if (path === '/sign-out') {
        if (request.headers['content-type']) {
          const input = await readJsonObject(request)
          assertExpectedAccount(activeAccount(), input)
        } else {
          request.resume()
        }
        if (token) sessions.delete(token)
        const browser = readCookie(request, atprotoBrowserCookie)
        if (browser) clearPendingAuthentication(browser)
        response.setHeader('Set-Cookie', `${sessionCookie}=; ${authenticationCookieAttributes}; Max-Age=0`)
        return sendJson(response, 200, null)
      }

      if (path === '/forums') {
        const input = await readJsonObject(request)
        const account = activeAccount()
        assertExpectedAccount(account, input)
        return sendCreation(response, await createForum(forums, account, {
          name: readString(input, 'name'),
          description: readOptionalString(input, 'description'),
        }))
      }

      if (subscriptionForumId) {
        const input = await readJsonObject(request)
        const provider = newsletter.forBrowser(() => ensureInboxBrowser(request, response))
        const result = await subscribeToForumEmails(forums, provider, subscriptionForumId, readString(input, 'email'), now)
        return sendResult(response, result)
      }
      if (path === demoUnsubscribePath) {
        const form = new URLSearchParams(await readFormBody(request, 'application/x-www-form-urlencoded', 'Send the unsubscribe action as a form.'))
        if (form.get('List-Unsubscribe') !== 'One-Click') throw new RequestError(400, 'Choose Unsubscribe to stop proposal emails.')
        const info = newsletter.unsubscribe(params.get('token') ?? '', now().toISOString())
        return sendUnsubscribeInfo(response, info)
      }

      if (proposalForumId) {
        const input = await readJsonObject(request)
        const account = activeAccount()
        assertExpectedAccount(account, input)
        const fields = {
          title: readString(input, 'title'),
          abstract: readString(input, 'abstract'),
        }
        const format = readString(input, 'format')
        if (account && format !== 'talk') throw new RequestError(400, 'The session format must be talk.')
        const result = await proposeTalk({ forums, proposals }, newsletter, account, proposalForumId, fields, now)
        if (result.ok && result.newsletter === 'failed') {
          console.error('The newsletter service could not accept proposal %s.', result.value.id)
        }
        return sendCreation(response, result)
      }
    }

    sendJson(response, 404, { message: 'The requested page could not be opened.' })
  }

  return (request, response, next) => {
    const target = request.url ?? ''
    const pathname = target.split('?')[0]
    if (pathname !== '/api' && !pathname.startsWith('/api/')) return next()

    if (request.headers.host !== host || (request.method === 'POST' && request.headers.origin !== origin)) {
      request.resume()
      return sendJson(response, 403, { message: 'Use the local address shown by the development server and try again.' })
    }

    void respond(request, response, pathname.slice('/api'.length), target.slice(pathname.length)).catch(error => {
      if (response.destroyed) return
      if (error instanceof RequestError) {
        sendJson(response, error.status, { message: error.message })
      } else {
        console.error(error)
        sendJson(response, 500, { message: 'The request could not be completed. Try again.' })
      }
    })
  }
}

class RequestError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function readCookie(request: IncomingMessage, name: string): string | undefined {
  return request.headers.cookie
    ?.split(';')
    .map(cookie => cookie.trim())
    .find(cookie => cookie.startsWith(`${name}=`))
    ?.slice(name.length + 1)
}

async function readFormBody(request: IncomingMessage, expectedMediaType: string, invalidTypeMessage: string) {
  const mediaType = request.headers['content-type']?.split(';')[0].trim().toLowerCase()
  if (mediaType !== expectedMediaType) {
    request.resume()
    throw new RequestError(415, invalidTypeMessage)
  }
  const chunks: Buffer[] = []
  let bytes = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length
    if (bytes > 64 * 1_024) {
      request.resume()
      throw new RequestError(413, 'The form details are too large.')
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks).toString('utf8')
}

async function readJsonObject(request: IncomingMessage): Promise<Record<string, unknown>> {
  const body = await readFormBody(request, 'application/json', 'Send the form details as JSON.')
  let value: unknown
  try {
    value = JSON.parse(body)
  } catch {
    throw new RequestError(400, 'The form details contain invalid JSON.')
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new RequestError(400, 'Enter the required form details.')
  }
  return value as Record<string, unknown>
}

function readString(input: Record<string, unknown>, key: string): string {
  const value = input[key]
  if (typeof value !== 'string') throw new RequestError(400, 'Enter the required form details.')
  return value
}

function readOptionalString(input: Record<string, unknown>, key: string): string | undefined {
  return input[key] === undefined ? undefined : readString(input, key)
}

function assertExpectedAccount(account: Account | null, input: Record<string, unknown>) {
  if (!account) return
  const expectedDid = readOptionalString(input, 'expectedDid')
  if (expectedDid !== undefined && account.did !== expectedDid) {
    throw new RequestError(409, 'The signed-in account changed. Switch back to your original account in another tab, then try again.')
  }
}

function redirectSignInFailure(response: ServerResponse, destination: string) {
  const authorForm = destination === createForumPath || parseProposeSessionPath(destination)
  redirect(response, authorForm ? `${destination}?signInError=1` : `${signInReturnPath(destination)}&signInError=1`)
}

function redirect(response: ServerResponse, location: string) {
  response.writeHead(303, { Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
  response.end()
}

function sendCreation(response: ServerResponse, result: Result<unknown> | CreateForumResult) {
  if (!result.ok && result.error === 'name_taken') return sendJson(response, 409, { message: result.message, forum: result.forum })
  sendResult(response, result, 201)
}

function sendResult(response: ServerResponse, result: Result<unknown>, status = 200) {
  if (result.ok) return sendJson(response, status, result.value)
  return sendJson(response, errorStatus[result.error], { message: result.message })
}

function sendUnsubscribeInfo(response: ServerResponse, info: { forumName: string; unsubscribed: boolean } | null) {
  if (!info) return sendJson(response, 404, { message: 'This unsubscribe link could not be opened.' })
  return sendJson(response, 200, info)
}

function sendJson(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  response.end(JSON.stringify(body))
}
