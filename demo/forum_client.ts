import type { ParticipantApi } from '../src/app/participant_app.tsx'
import { forumPath, proposalPath } from '../src/app/paths.ts'
import type { Identity } from '../src/domain/identity.ts'

async function request<T>(path: string, operation = 'GET', body?: object): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method: operation,
      ...(body && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    })
  } catch {
    throw new Error('The local forum service could not be reached. Try again.')
  }
  if (!response.ok) {
    const problem = await response.json().catch(() => null)
    throw new Error(typeof problem?.message === 'string' ? problem.message : 'The forum service could not complete the request. Try again.')
  }
  return response.json().catch(() => {
    throw new Error('The local forum service could not complete the request. Try again.')
  })
}

export const forumClient: ParticipantApi & { signIn: () => Promise<Identity> } = {
  session: () => request('/session'),
  signIn: () => request('/sign-in', 'POST'),
  createForum: input => request('/forums', 'POST', input),
  forum: forumId => request(forumPath(forumId)),
  publishProposal: (forumId, input) => request(`${forumPath(forumId)}/proposals`, 'POST', input),
  proposal: (forumId, proposalId) => request(proposalPath(forumId, proposalId)),
}
