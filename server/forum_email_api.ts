import type { IncomingMessage, ServerResponse } from 'node:http'
import { parseForumSubscriptionApiPath } from '../client/api_paths.ts'
import { forumOneClickApiPath, forumRejoinPath, forumUnsubscribePath } from '../src/app/forum_email_paths.ts'
import type { ForumRepository } from '../src/ports/repositories/forum_repository.ts'
import type { createForumEmails } from '../src/use_cases/forum_emails/forum_emails.ts'
import { subscribeToForumEmails } from '../src/use_cases/subscribe_to_forum_emails/subscribe_to_forum_emails.ts'
import { readFormBody, readJsonObject, readString, RequestError, sendJson, sendResult } from './http.ts'

export interface ForumEmailRoutesOptions {
  emails: Pick<ReturnType<typeof createForumEmails>, 'subscribe' | 'readUnsubscribeInfo' | 'unsubscribe' | 'readRejoinInfo' | 'confirmRejoin'>
  getSignupContext?: (request: IncomingMessage, response: ServerResponse) => string
  wordingVersion?: string
  allowSignup?: (request: IncomingMessage) => boolean
}

const oneClickPath = forumOneClickApiPath.slice('/api'.length)
const oneClickTypeMessage = 'Send the one-click unsubscribe action as a form.'

async function readOneClickForm(request: IncomingMessage) {
  const contentType = request.headers['content-type'] ?? ''
  const mediaType = contentType.split(';', 1)[0].trim().toLowerCase()
  if (mediaType !== 'application/x-www-form-urlencoded' && mediaType !== 'multipart/form-data') {
    request.resume()
    throw new RequestError(415, oneClickTypeMessage)
  }
  const body = await readFormBody(request, mediaType, oneClickTypeMessage)
  const form = await new Response(body, { headers: { 'Content-Type': contentType } }).formData().catch(() => null)
  const action = form?.getAll('List-Unsubscribe')
  if (action?.length !== 1 || action[0] !== 'One-Click') {
    throw new RequestError(400, 'Choose Unsubscribe to stop forum emails.')
  }
}

export function createForumEmailRoutes(
  { emails, getSignupContext, wordingVersion, allowSignup }: ForumEmailRoutesOptions,
  forums: ForumRepository,
  now: () => Date,
) {
  return async (request: IncomingMessage, response: ServerResponse, path: string, params: URLSearchParams) => {
    const forumId = parseForumSubscriptionApiPath(path)
    if (forumId && request.method === 'POST') {
      if (allowSignup && !allowSignup(request)) {
        request.resume()
        throw new RequestError(429, 'Too many email requests. Try again later.')
      }
      const input = await readJsonObject(request)
      const email = readString(input, 'email')
      const result = await subscribeToForumEmails(forums, {
        subscribe(signup) {
          return emails.subscribe({ ...signup, deliveryContext: getSignupContext?.(request, response) })
        },
      }, forumId, email, now, { wordingVersion })
      sendResult(response, result)
      return true
    }

    const unsubscribe = path === forumUnsubscribePath || path === oneClickPath
    if (!unsubscribe && path !== forumRejoinPath) return false

    response.setHeader('Referrer-Policy', 'no-referrer')
    if (path === oneClickPath) await readOneClickForm(request)
    else if (request.method === 'POST') request.resume()

    const token = params.get('token') ?? ''
    const preview = request.method === 'GET'
    const info = unsubscribe
      ? preview ? emails.readUnsubscribeInfo(token) : emails.unsubscribe(token)
      : preview ? emails.readRejoinInfo(token) : emails.confirmRejoin(token)
    sendJson(response, info ? 200 : 404, info ?? {
      message: `This ${unsubscribe ? 'unsubscribe' : 'rejoin'} link could not be opened.`,
    })
    return true
  }
}
