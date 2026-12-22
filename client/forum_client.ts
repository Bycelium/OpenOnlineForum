import type { BookmarkSignIn } from '../src/app/bookmark_sign_in.ts'
import { forumRejoinPath, forumUnsubscribePath } from '../src/app/forum_email_paths.ts'
import type { ParticipantApi } from '../src/app/participant_app.tsx'
import type { ForumView } from '../src/ports/queries/forum_queries.ts'
import { bookmarkApiPath, interestsApiPath, sessionApiPath, sessionsApiPath, subscribeApiPath } from './api_paths.ts'

export async function sendRequest(path: string, operation: string, body?: object): Promise<Response> {
  try {
    return await fetch(`/api${path}`, {
      method: operation,
      ...(body && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    })
  } catch {
    throw new Error('The forum service could not be reached. Try again.')
  }
}

export async function readResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const problem = await response.json().catch(() => null)
    const message = typeof problem?.message === 'string' ? problem.message : 'The forum service could not complete the request. Try again.'
    throw new Error(message, { cause: response.status })
  }
  return response.json().catch(() => {
    throw new Error('The forum service could not complete the request. Try again.')
  })
}

export async function request<T>(path: string, operation = 'GET', body?: object): Promise<T> {
  return readResponse(await sendRequest(path, operation, body))
}

export async function subscribeToForum(forumId: string, email: string): Promise<void> {
  await request(subscribeApiPath(forumId), 'POST', { email })
}

export type ForumEmailAction = 'unsubscribe' | 'rejoin'

export function loadForumEmailAction(action: ForumEmailAction, token: string, method: 'GET' | 'POST' = 'GET') {
  const path = action === 'unsubscribe' ? forumUnsubscribePath : forumRejoinPath
  return request<{ forumName: string; unsubscribed?: boolean }>(`${path}?${new URLSearchParams({ token })}`, method)
}

export const forumClient: ParticipantApi & {
  startAtprotoSignIn: (handle: string, returnTo: string, bookmark?: BookmarkSignIn) => Promise<{ authorizationUrl: string }>
} = {
  activeAccount: () => request('/session'),
  startAtprotoSignIn: (handle, returnTo, bookmark) => request('/auth/start', 'POST', { handle, returnTo, bookmark }),
  async signOut(expectedDid) {
    await request('/sign-out', 'POST', { expectedDid })
  },
  forums: () => request('/forums'),
  findForumByName: name => request(`/forums?${new URLSearchParams({ name })}`),
  forum: slug => request(`/forums?${new URLSearchParams({ slug })}`),
  async createForum(input, expectedDid) {
    const response = await sendRequest('/forums', 'POST', { ...input, expectedDid })
    if (response.status === 409) {
      const conflict = await response.json().catch(() => null) as { forum?: ForumView; message?: string } | null
      if (typeof conflict?.message === 'string') {
        if (conflict.forum) return { ok: false, error: 'name_taken', forum: conflict.forum, message: conflict.message }
        throw new Error(conflict.message)
      }
      throw new Error('The forum service could not complete the request. Try again.')
    }
    return { ok: true, value: await readResponse<ForumView>(response) }
  },
  publishSession: (forumId, input, expectedDid) => request(sessionsApiPath(forumId), 'POST', { ...input, format: 'talk', expectedDid }),
  editSession: (forumId, sessionId, input, expectedDid, expectedEditedAt) =>
    request(sessionApiPath(forumId, sessionId), 'PATCH', { ...input, expectedDid, expectedEditedAt }),
  interests: forumId => request(interestsApiPath(forumId)),
  setInterest: (forumId, sessionId, interested, expectedDid, intent) =>
    request(bookmarkApiPath(forumId, sessionId), 'POST', { interested, expectedDid, intent }),
  sessions: forumId => request(sessionsApiPath(forumId)),
  readSession: (forumId, sessionId) => request(sessionApiPath(forumId, sessionId)),
}
