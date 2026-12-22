import type { IncomingMessage, ServerResponse } from 'node:http'
import { parseBookmarkApiPath, parseInterestsApiPath, parseSessionApiPath, parseSessionsApiPath } from '../client/api_paths.ts'
import { atprotoCallbackPath, type AtprotoAuthentication } from '../src/adapters/authentication/atproto/index.ts'
import { forumOneClickApiPath } from '../src/app/forum_email_paths.ts'
import type { Account } from '../src/domain/account.ts'
import { invalidEstimatedDurationMessage } from '../src/domain/estimated_duration.ts'
import { invalidPresentationLanguageMessage, type TalkInput } from '../src/domain/talk.ts'
import { AppViewUnavailable, type Persistence } from '../src/ports/persistence.ts'
import { browseForums } from '../src/use_cases/browse_forums/browse_forums.ts'
import { browseInterests } from '../src/use_cases/browse_sessions/browse_interests.ts'
import { browseSessions } from '../src/use_cases/browse_sessions/browse_sessions.ts'
import { createForum } from '../src/use_cases/create_forum/create_forum.ts'
import { editRequiresSignIn, editTalk } from '../src/use_cases/edit_talk/edit_talk.ts'
import { setInterest } from '../src/use_cases/mark_interest/set_interest.ts'
import { publishTalk } from '../src/use_cases/publish_talk/publish_talk.ts'
import { readSession } from '../src/use_cases/read_session/read_session.ts'
import { browserAuthentication } from './browser_authentication.ts'
import { createForumEmailRoutes, type ForumEmailRoutesOptions } from './forum_email_api.ts'
import { assertExpectedAccount, readJsonObject, readOptionalString, readString, RequestError, sendCreation, sendJson, sendResult } from './http.ts'

interface ExtraRoute {
  request: IncomingMessage
  response: ServerResponse
  path: string
  params: URLSearchParams
  signIn(account: Account, input: Record<string, unknown>): Promise<void>
}

export interface ForumApiOptions {
  origin: string
  atproto: AtprotoAuthentication
  persistence: Persistence
  now?: () => Date
  sessionNow?: () => number
  mail: ForumEmailRoutesOptions
  ready?: Promise<void>
  extraRoute?: (route: ExtraRoute) => Promise<boolean>
}

export type ForumApi = (request: IncomingMessage, response: ServerResponse, next: () => void) => void

const apiPrefix = '/api'
const maxRequestTargetLength = 8192

function readTalkFields(input: Record<string, unknown>): TalkInput {
  const { estimatedDurationMinutes, presentationLanguage } = input
  if (typeof estimatedDurationMinutes !== 'number') throw new RequestError(400, invalidEstimatedDurationMessage)
  if (typeof presentationLanguage !== 'string') throw new RequestError(400, invalidPresentationLanguageMessage)
  return {
    title: readString(input, 'title'),
    abstract: readString(input, 'abstract'),
    estimatedDurationMinutes,
    presentationLanguage,
  }
}

export function createForumApi({
  origin, atproto, persistence: { bookmarks, forums, sessions, forumQueries, interestQueries, sessionQueries },
  now = () => new Date(), sessionNow = Date.now, mail, ready, extraRoute,
}: ForumApiOptions): ForumApi {
  const site = new URL(origin)
  const secure = site.protocol === 'https:'
  if (!secure && (site.protocol !== 'http:' || site.hostname !== '127.0.0.1')) {
    throw new Error('The forum API requires HTTPS or an HTTP loopback address.')
  }
  const forRequest = browserAuthentication(atproto, secure, sessionNow, sessionQueries)
  const readyToServe = ready?.then(() => true, () => false)
  const emailRoute = createForumEmailRoutes(mail, forums, now)

  async function respond(
    request: IncomingMessage, response: ServerResponse, path: string, query: string,
    sessionRoute: ReturnType<typeof parseSessionApiPath>,
  ) {
    if (readyToServe && !await readyToServe) throw new Error('Forum storage setup failed.')
    const params = new URLSearchParams(query)
    if (await emailRoute(request, response, path, params)) return
    const authentication = forRequest(request, response)
    const sessionForumId = parseSessionsApiPath(path)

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
      const interestsForumId = parseInterestsApiPath(path)
      if (interestsForumId) {
        const rows = await browseInterests(interestQueries, interestsForumId, authentication.activeAccount())
        return rows
          ? sendJson(response, 200, rows)
          : sendJson(response, 404, { message: 'The requested forum could not be opened.' })
      }
      if (sessionRoute) {
        const page = await readSession(sessionQueries, sessionRoute.forumId, sessionRoute.sessionId)
        return page
          ? sendJson(response, 200, page)
          : sendJson(response, 404, { message: 'This session could not be opened.' })
      }
      if (sessionForumId) {
        const summaries = await browseSessions(sessionQueries, sessionForumId)
        return summaries
          ? sendJson(response, 200, summaries)
          : sendJson(response, 404, { message: 'The requested forum could not be opened.' })
      }
    }

    if (sessionRoute && request.method === 'PATCH') {
      const input = await readJsonObject(request)
      const account = authentication.activeAccount()
      if (!account) return sendResult(response, editRequiresSignIn)
      assertExpectedAccount(account, input, 'required')
      const expectedEditedAt = input.expectedEditedAt === null ? null : readString(input, 'expectedEditedAt')
      const { forumId, sessionId } = sessionRoute
      const fields = { ...readTalkFields(input), expectedEditedAt }
      return sendResult(response, await editTalk(sessions, account, forumId, sessionId, fields, now))
    }

    if (request.method === 'POST') {
      const bookmark = parseBookmarkApiPath(path)
      if (bookmark) {
        const { forumId, sessionId } = bookmark
        const input = await readJsonObject(request)
        const account = authentication.activeAccount()
        assertExpectedAccount(account, input, 'required')
        const { interested } = input
        if (typeof interested !== 'boolean') throw new RequestError(400, 'Choose whether to mark interest.')
        const intent = readOptionalString(input, 'intent')
        if (intent !== undefined) authentication.consumeBookmark(intent, forumId, sessionId, interested)
        const result = await setInterest({
          sessions, bookmarks: authentication.sessionBookmarks(bookmarks),
        }, account, forumId, sessionId, interested)
        if (!result.ok) return sendResult(response, result)
        const rows = await browseInterests(interestQueries, forumId, account)
        const row = rows?.find(item => item.sessionId === sessionId)
        if (!row) throw new RequestError(503, 'Your interests could not be loaded. Try again.')
        return sendJson(response, 200, row)
      }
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
      if (sessionForumId) {
        const input = await readJsonObject(request)
        const account = authentication.activeAccount()
        assertExpectedAccount(account, input)
        const fields = readTalkFields(input)
        const format = readString(input, 'format')
        if (account && format !== 'talk') throw new RequestError(400, 'The session format must be talk.')
        return sendCreation(response, await publishTalk({ forums, sessions }, account, sessionForumId, fields, now))
      }
    }

    if (await extraRoute?.({ request, response, path, params, signIn: authentication.signInWithAccount })) return
    request.resume()
    sendJson(response, 404, { message: 'The requested page could not be opened.' })
  }

  return (request, response, next) => {
    const target = request.url ?? ''
    const queryStart = target.indexOf('?')
    const pathname = queryStart === -1 ? target : target.slice(0, queryStart)
    if (pathname !== apiPrefix && !pathname.startsWith(`${apiPrefix}/`)) return next()

    const path = pathname.slice(apiPrefix.length)
    const sessionRoute = parseSessionApiPath(path)
    const method = request.method
    const sessionEdit = sessionRoute !== null && method === 'PATCH'
    const oneClick = pathname === forumOneClickApiPath
    const requiresOrigin = (method === 'POST' && !oneClick) || sessionEdit
    if (request.headers.host !== site.host || (requiresOrigin && request.headers.origin !== site.origin)) {
      request.resume()
      return sendJson(response, 403, { message: 'Open the site at its configured address and try again.' })
    }
    if (target.length > maxRequestTargetLength) {
      request.resume()
      return sendJson(response, 414, { message: 'The request address is too long.' })
    }
    if (oneClick ? method !== 'POST' : method !== 'GET' && (sessionRoute ? !sessionEdit : method !== 'POST')) {
      request.resume()
      response.setHeader('Allow', oneClick ? 'POST' : sessionRoute ? 'GET, PATCH' : 'GET, POST')
      return sendJson(response, 405, { message: 'This request method is unavailable.' })
    }

    void respond(request, response, path, target.slice(pathname.length), sessionRoute).catch(error => {
      if (response.destroyed) return
      if (error instanceof AppViewUnavailable) {
        sendJson(response, 503, { message: 'The public forum data is temporarily unavailable. Try again.' })
      } else if (error instanceof RequestError) {
        sendJson(response, error.status, { message: error.message })
      } else {
        console.error('The forum API could not complete a request.')
        sendJson(response, 500, { message: 'The request could not be completed. Try again.' })
      }
    })
  }
}
