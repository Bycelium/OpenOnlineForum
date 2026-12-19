import type { ParticipantApi } from '../src/app/participant_app.tsx'
import type { Forum } from '../src/domain/forum.ts'
import type { Identity } from '../src/domain/identity.ts'
import { proposalApiPath, proposalsApiPath } from './api_paths.ts'
import type { DemoAccountId } from './demo_accounts.ts'

async function sendRequest(path: string, operation: string, body?: object): Promise<Response> {
  try {
    return await fetch(`/api${path}`, {
      method: operation,
      ...(body && {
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
    throw new Error(typeof problem?.message === 'string' ? problem.message : 'The forum service could not complete the request. Try again.')
  }
  return response.json().catch(() => {
    throw new Error('The local forum service could not complete the request. Try again.')
  })
}

async function request<T>(path: string, operation = 'GET', body?: object): Promise<T> {
  return readResponse(await sendRequest(path, operation, body))
}

export const forumClient: ParticipantApi & { signIn: (account: DemoAccountId) => Promise<Identity> } = {
  session: () => request('/session'),
  signIn: account => request('/sign-in', 'POST', { account }),
  async signOut(expectedDid) {
    await request('/sign-out', 'POST', { expectedDid })
  },
  forums: () => request('/forums'),
  findForumByName: name => request(`/forums?${new URLSearchParams({ name })}`),
  forum: slug => request(`/forums?${new URLSearchParams({ slug })}`),
  async createForum(input, expectedDid) {
    const response = await sendRequest('/forums', 'POST', { ...input, expectedDid })
    if (response.status === 409) {
      const conflict = await response.json().catch(() => null) as { forum?: Forum; message?: string } | null
      if (typeof conflict?.message === 'string') {
        if (conflict.forum) return { ok: false, error: 'name_taken', forum: conflict.forum, message: conflict.message }
        throw new Error(conflict.message)
      }
      throw new Error('The forum service could not complete the request. Try again.')
    }
    return { ok: true, value: await readResponse<Forum>(response) }
  },
  publishProposal: (forumId, input, expectedDid) => request(proposalsApiPath(forumId), 'POST', { ...input, format: 'talk', expectedDid }),
  proposals: forumId => request(proposalsApiPath(forumId)),
  proposal: (forumId, proposalId) => request(proposalApiPath(forumId, proposalId)),
}
