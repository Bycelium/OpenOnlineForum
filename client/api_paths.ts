export function proposalsApiPath(forumId: string): string {
  return `/forums/${forumId}/proposals`
}

export function proposalApiPath(forumId: string, proposalId: string): string {
  return `${proposalsApiPath(forumId)}/${proposalId}`
}

export function subscribeApiPath(forumId: string): string {
  return `/forums/${forumId}/subscribe`
}

export function parseForumSubscriptionApiPath(pathname: string): string | null {
  return /^\/forums\/([a-zA-Z0-9_-]+)\/subscribe$/.exec(pathname)?.[1] ?? null
}

export function parseProposalsApiPath(pathname: string): string | null {
  return /^\/forums\/([a-zA-Z0-9_-]+)\/proposals$/.exec(pathname)?.[1] ?? null
}

export function parseProposalApiPath(pathname: string): { forumId: string; proposalId: string } | null {
  const match = /^\/forums\/([a-zA-Z0-9_-]+)\/proposals\/([a-zA-Z0-9_-]+)$/.exec(pathname)
  return match ? { forumId: match[1], proposalId: match[2] } : null
}
