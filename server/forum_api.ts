import type { IncomingMessage, ServerResponse } from 'node:http'
import { parseProposalApiPath, parseProposalsApiPath } from '../client/api_paths.ts'
import { atprotoCallbackPath, type AtprotoAuthentication } from '../src/adapters/authentication/atproto/index.ts'
import type { Account } from '../src/domain/account.ts'
import type { ForumNewsletter } from '../src/ports/forum_newsletter.ts'
import type { Persistence } from '../src/ports/persistence.ts'
import { browseForums } from '../src/use_cases/browse_forums/browse_forums.ts'
import { browseProposals } from '../src/use_cases/browse_proposals/browse_proposals.ts'
import { createForum } from '../src/use_cases/create_forum/create_forum.ts'
import { proposeTalk } from '../src/use_cases/propose_talk/propose_talk.ts'
import { readProposal } from '../src/use_cases/read_proposal/read_proposal.ts'
import { browserAuthentication } from './browser_authentication.ts'
import { assertExpectedAccount, readJsonObject, readOptionalString, readString, RequestError, sendCreation, sendJson } from './http.ts'

interface ExtraRoute {
  request: IncomingMessage
  response: ServerResponse
  path: string
  params: URLSearchParams
  signIn(account: Account): void
}

export interface ForumApiOptions {
  origin: string
  atproto: AtprotoAuthentication
  persistence: Persistence
  now?: () => Date
  sessionNow?: () => number
  newsletter?: Pick<ForumNewsletter, 'publishProposal'>
  ready?: Promise<void>
  extraRoute?: (route: ExtraRoute) => Promise<boolean>
}

export type ForumApi = (request: IncomingMessage, response: ServerResponse, next: () => void) => void

const apiPrefix = '/api'
const maxRequestTargetLength = 8192
const newsletterDisabled: Pick<ForumNewsletter, 'publishProposal'> = {
  async publishProposal() {},
}

export function createForumApi({
  origin, atproto, persistence: { forums, proposals, forumQueries, proposalQueries },
  now = () => new Date(), sessionNow = Date.now, newsletter = newsletterDisabled, ready, extraRoute,
}: ForumApiOptions): ForumApi {
  const site = new URL(origin)
  const secure = site.protocol === 'https:'
  if (!secure && (site.protocol !== 'http:' || site.hostname !== '127.0.0.1')) {
    throw new Error('The forum API requires HTTPS or an HTTP loopback address.')
  }
  const forRequest = browserAuthentication(atproto, secure, sessionNow)
  const readyToServe = ready?.then(() => true, () => false)

  async function respond(request: IncomingMessage, response: ServerResponse, path: string, query: string) {
    if (readyToServe && !await readyToServe) throw new Error('Forum storage setup failed.')
    const authentication = forRequest(request, response)
    const params = new URLSearchParams(query)
    const proposalForumId = parseProposalsApiPath(path)

    if (request.method === 'GET') {
      if (path === '/session') {
        authentication.ensureBrowser()
        return sendJson(response, 200, authentication.activeAccount())
      }
      if (path === atprotoCallbackPath.slice(apiPrefix.length)) return authentication.finishAtproto(params)
      if (path === '/forums') {
        const name = params.get('name')
        if (name !== null) return sendJson(response, 200, await forumQueries.findForumByName(name))
        const slug = params.get('slug')
        if (slug !== null) return sendJson(response, 200, await forumQueries.findForumBySlug(slug))
        return sendJson(response, 200, await browseForums(forumQueries))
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
      if (path === '/auth/start') return authentication.startAtproto()
      if (path === '/sign-out') {
        if (request.headers['content-type']) {
          const input = await readJsonObject(request)
          assertExpectedAccount(authentication.activeAccount(), input)
        } else {
          request.resume()
        }
        authentication.signOut()
        return sendJson(response, 200, null)
      }
      if (path === '/forums') {
        const input = await readJsonObject(request)
        const account = authentication.activeAccount()
        assertExpectedAccount(account, input)
        return sendCreation(response, await createForum(forums, account, {
          name: readString(input, 'name'),
          description: readOptionalString(input, 'description'),
        }))
      }
      if (proposalForumId) {
        const input = await readJsonObject(request)
        const account = authentication.activeAccount()
        assertExpectedAccount(account, input)
        const fields = { title: readString(input, 'title'), abstract: readString(input, 'abstract') }
        const format = readString(input, 'format')
        if (account && format !== 'talk') throw new RequestError(400, 'The session format must be talk.')
        const result = await proposeTalk({ forums, proposals }, newsletter, account, proposalForumId, fields, now)
        if (result.ok && result.newsletter === 'failed') {
          console.error('The newsletter service could not accept proposal %s.', result.value.id)
        }
        return sendCreation(response, result)
      }
    }

    if (await extraRoute?.({ request, response, path, params, signIn: authentication.signIn })) return
    request.resume()
    sendJson(response, 404, { message: 'The requested page could not be opened.' })
  }

  return (request, response, next) => {
    const target = request.url ?? ''
    const queryStart = target.indexOf('?')
    const pathname = queryStart === -1 ? target : target.slice(0, queryStart)
    if (pathname !== apiPrefix && !pathname.startsWith(`${apiPrefix}/`)) return next()

    if (request.headers.host !== site.host || (request.method === 'POST' && request.headers.origin !== site.origin)) {
      request.resume()
      return sendJson(response, 403, { message: 'Open the site at its configured address and try again.' })
    }
    if (target.length > maxRequestTargetLength) {
      request.resume()
      return sendJson(response, 414, { message: 'The request address is too long.' })
    }
    if (request.method !== 'GET' && request.method !== 'POST') {
      request.resume()
      response.setHeader('Allow', 'GET, POST')
      return sendJson(response, 405, { message: 'This request method is unavailable.' })
    }

    void respond(request, response, pathname.slice(apiPrefix.length), target.slice(pathname.length)).catch(error => {
      if (response.destroyed) return
      if (error instanceof RequestError) {
        sendJson(response, error.status, { message: error.message })
      } else {
        console.error('The forum API could not complete a request.')
        sendJson(response, 500, { message: 'The request could not be completed. Try again.' })
      }
    })
  }
}
