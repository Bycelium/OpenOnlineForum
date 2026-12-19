import { randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Connect } from 'vite'
import { createInMemoryForumRepository } from '../src/adapters/in_memory_forum_repository.ts'
import type { Identity } from '../src/domain/identity.ts'
import { browseForums } from '../src/use_cases/browse_forums/browse_forums.ts'
import { browseProposals } from '../src/use_cases/browse_proposals/browse_proposals.ts'
import { createForum, type CreateForumResult } from '../src/use_cases/create_forum/create_forum.ts'
import { proposeTalk } from '../src/use_cases/propose_talk/propose_talk.ts'
import { readProposal } from '../src/use_cases/read_proposal/read_proposal.ts'
import type { Result } from '../src/use_cases/result.ts'
import { subscribeToForumEmails } from '../src/use_cases/subscribe_to_forum_emails/subscribe_to_forum_emails.ts'
import { parseForumSubscriptionApiPath, parseProposalApiPath, parseProposalsApiPath } from './api_paths.ts'
import { demoAccounts } from './demo_accounts.ts'
import { createDemoNewsletterProvider } from './demo_newsletter_provider.ts'
import { demoInboxPath, demoUnsubscribePath } from './newsletter_paths.ts'
import { seedDemoForums } from './seed_forums.ts'

const sessionCookie = 'open_online_forum_session'
const inboxCookie = 'open_online_forum_inbox'
const cookieAttributes = 'Path=/api; HttpOnly; SameSite=Strict'
const errorStatus = { sign_in_required: 401, not_found: 404, invalid_input: 400 }

export function createForumApi({ now = () => new Date() }: { now?: () => Date } = {}): Connect.NextHandleFunction {
  const newsletter = createDemoNewsletterProvider()
  const repository = createInMemoryForumRepository()
  const setup = seedDemoForums(repository)
  const sessions = new Map<string, Identity>()

  function ensureInboxBrowser(request: IncomingMessage, response: ServerResponse): string {
    const existing = readCookie(request, inboxCookie)
    if (existing && newsletter.hasBrowser(existing)) return existing
    const browserId = newsletter.addBrowser()
    response.setHeader('Set-Cookie', `${inboxCookie}=${browserId}; ${cookieAttributes}`)
    return browserId
  }

  async function respond(request: IncomingMessage, response: ServerResponse, path: string, query: string) {
    await setup
    const token = readCookie(request, sessionCookie)
    const activeIdentity = () => (token ? sessions.get(token) : undefined) ?? null
    const proposalForumId = parseProposalsApiPath(path)
    const subscriptionForumId = parseForumSubscriptionApiPath(path)
    const params = new URLSearchParams(query)

    if (request.method === 'GET') {
      if (path === '/session') {
        return sendJson(response, 200, activeIdentity())
      }
      if (path === '/forums') {
        const name = params.get('name')
        if (name !== null) return sendJson(response, 200, await repository.findForumByName(name))
        const slug = params.get('slug')
        if (slug !== null) return sendJson(response, 200, await repository.findForumBySlug(slug))
        return sendJson(response, 200, await browseForums(repository))
      }
      if (path === demoInboxPath) {
        return sendJson(response, 200, newsletter.inbox(readCookie(request, inboxCookie)))
      }
      if (path === demoUnsubscribePath) {
        const info = newsletter.readUnsubscribeInfo(params.get('token') ?? '')
        return sendUnsubscribeInfo(response, info)
      }

      const proposal = parseProposalApiPath(path)
      if (proposal) {
        const page = await readProposal(repository, proposal.forumId, proposal.proposalId)
        return page
          ? sendJson(response, 200, page)
          : sendJson(response, 404, { message: 'This proposal could not be opened.' })
      }

      if (proposalForumId) {
        const proposals = await browseProposals(repository, proposalForumId)
        return proposals
          ? sendJson(response, 200, proposals)
          : sendJson(response, 404, { message: 'The requested forum could not be opened.' })
      }
    }

    if (request.method === 'POST') {
      if (path === '/sign-in') {
        const input = await readJsonObject(request)
        const identity = activeIdentity()
        const account = demoAccounts.find(choice => choice.id === input.account)
        if (!account) throw new RequestError(400, 'Choose a demo account.')
        if (identity && identity.did !== account.identity.did) {
          throw new RequestError(409, 'Sign out before choosing a different demo account.')
        }
        if (!identity) {
          const session = randomUUID()
          sessions.set(session, account.identity)
          response.setHeader('Set-Cookie', `${sessionCookie}=${session}; ${cookieAttributes}`)
        }
        return sendJson(response, 200, account.identity)
      }

      if (path === '/sign-out') {
        if (request.headers['content-type']) {
          const input = await readJsonObject(request)
          assertExpectedAccount(activeIdentity(), input)
        } else {
          request.resume()
        }
        if (token) sessions.delete(token)
        response.setHeader('Set-Cookie', `${sessionCookie}=; ${cookieAttributes}; Max-Age=0`)
        return sendJson(response, 200, null)
      }

      if (path === '/forums') {
        const input = await readJsonObject(request)
        const identity = activeIdentity()
        assertExpectedAccount(identity, input)
        return sendCreation(response, await createForum(repository, identity, {
          name: readString(input, 'name'),
          description: readOptionalString(input, 'description'),
        }))
      }

      if (subscriptionForumId) {
        const input = await readJsonObject(request)
        const provider = newsletter.forBrowser(() => ensureInboxBrowser(request, response))
        const result = await subscribeToForumEmails(repository, provider, subscriptionForumId, readString(input, 'email'), now)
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
        const identity = activeIdentity()
        assertExpectedAccount(identity, input)
        const fields = {
          title: readString(input, 'title'),
          abstract: readString(input, 'abstract'),
        }
        const format = readString(input, 'format')
        if (identity && format !== 'talk') throw new RequestError(400, 'The session format must be talk.')
        const result = await proposeTalk(repository, newsletter, identity, proposalForumId, fields, now)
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
  constructor(readonly status: number, message: string) {
    super(message)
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

function assertExpectedAccount(identity: Identity | null, input: Record<string, unknown>) {
  if (!identity) return
  const expectedDid = readOptionalString(input, 'expectedDid')
  if (expectedDid !== undefined && identity.did !== expectedDid) {
    throw new RequestError(409, 'The signed-in account changed. Switch back to your original account in another tab, then try again.')
  }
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
