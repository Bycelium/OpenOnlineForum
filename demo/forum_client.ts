import type { ParticipantApi } from '../src/app/participant_app.tsx'
import type { Account } from '../src/domain/account.ts'
import type { ForumView } from '../src/ports/queries/forum_queries.ts'
import { proposalApiPath, proposalsApiPath, subscribeApiPath } from './api_paths.ts'
import type { DemoAccountId } from './demo_accounts.ts'
import { unsubscribePath } from './newsletter_paths.ts'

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
    throw new Error('The local forum service could not be reached. Try again.')
  }
}

async function readResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const problem = await response.json().catch(() => null)
    const message = typeof problem?.message === 'string' ? problem.message : 'The forum service could not complete the request. Try again.'
    throw new Error(message, { cause: response.status })
  }
  return response.json().catch(() => {
    throw new Error('The local forum service could not complete the request. Try again.')
  })
}

async function request<T>(path: string, operation = 'GET', body?: object): Promise<T> {
  return readResponse(await sendRequest(path, operation, body))
}

export const forumClient: ParticipantApi & { signIn: (account: DemoAccountId) => Promise<Account>; startAtprotoSignIn: (handle: string, returnTo: string) => Promise<{ authorizationUrl: string }> } = {
  session: () => request('/session'),
  signIn: account => request('/sign-in', 'POST', { account }),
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
  publishProposal: (forumId, input, expectedDid) => request(proposalsApiPath(forumId), 'POST', { ...input, format: 'talk', expectedDid }),
  proposals: forumId => request(proposalsApiPath(forumId)),
  proposal: (forumId, proposalId) => request(proposalApiPath(forumId, proposalId)),
  async subscribeToForum(forumId, email) {
    const signup = () => request(subscribeApiPath(forumId), 'POST', { email })
    // Let the first signup set the shared inbox cookie before another tab submits.
    await (navigator.locks ? navigator.locks.request('demo-forum-signup', signup) : signup())
  },
}

interface UnsubscribeInfo {
  forumName: string
  unsubscribed: boolean
}

export function loadDemoUnsubscribe(token: string): Promise<UnsubscribeInfo> {
  return request(unsubscribePath(token))
}

export async function confirmDemoUnsubscribe(token: string): Promise<UnsubscribeInfo> {
  return readResponse(await sendRequest(unsubscribePath(token), 'POST', new URLSearchParams({ 'List-Unsubscribe': 'One-Click' })))
}
