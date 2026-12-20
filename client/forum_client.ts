import type { ParticipantApi } from '../src/app/participant_app.tsx'
import type { ForumView } from '../src/ports/queries/forum_queries.ts'
import { sessionApiPath, sessionsApiPath } from './api_paths.ts'

async function sendRequest(path: string, operation: string, body?: object | URLSearchParams): Promise<Response> {
  try {
    return await fetch(`/api${path}`, {
      method: operation,
      ...(body instanceof URLSearchParams ? { body } : body && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    })
  } catch {
    throw new Error('The forum service could not be reached. Try again.')
  }
}

async function readResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const problem = await response.json().catch(() => null)
    const message = typeof problem?.message === 'string' ? problem.message : 'The forum service could not complete the request. Try again.'
    throw new Error(message, { cause: response.status })
  }
  return response.json().catch(() => {
    throw new Error('The forum service could not complete the request. Try again.')
  })
}

export async function request<T>(path: string, operation = 'GET', body?: object | URLSearchParams): Promise<T> {
  return readResponse(await sendRequest(path, operation, body))
}

export const forumClient: ParticipantApi & {
  startAtprotoSignIn: (handle: string, returnTo: string) => Promise<{ authorizationUrl: string }>
} = {
  activeAccount: () => request('/session'),
  startAtprotoSignIn: (handle, returnTo) => request('/auth/start', 'POST', { handle, returnTo }),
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
  sessions: forumId => request(sessionsApiPath(forumId)),
  readSession: (forumId, sessionId) => request(sessionApiPath(forumId, sessionId)),
}
