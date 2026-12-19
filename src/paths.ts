export function forumPath(forumId: string): string {
  return `/forums/${forumId}`
}

export function proposalPath(forumId: string, proposalId: string): string {
  return `${forumPath(forumId)}/proposals/${proposalId}`
}

export function parseForumPath(pathname: string): string | null {
  return /^\/forums\/([a-zA-Z0-9_-]+)$/.exec(pathname)?.[1] ?? null
}

export function parseProposalPath(pathname: string): { forumId: string; proposalId: string } | null {
  const match = /^\/forums\/([a-zA-Z0-9_-]+)\/proposals\/([a-zA-Z0-9_-]+)$/.exec(pathname)
  return match ? { forumId: match[1], proposalId: match[2] } : null
}
