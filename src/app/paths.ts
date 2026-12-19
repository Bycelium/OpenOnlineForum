export const createForumPath = '/create-forum'
export const signInPath = '/sign-in'
export const emailPrivacyPath = '/privacy/email/notifications'

export function signInReturnPath(returnTo: string): string {
  return `${signInPath}?${new URLSearchParams({ returnTo })}`
}

export function forumPath(forumSlug: string): string {
  return `/${encodeURIComponent(forumSlug)}`
}

export function proposeSessionPath(forumSlug: string): string {
  return `${forumPath(forumSlug)}/propose`
}

export function proposalPath(forumSlug: string, proposalSlug: string): string {
  return `${forumPath(forumSlug)}/${encodeURIComponent(proposalSlug)}`
}

function decodeSlug(segment: string): string | null {
  try {
    const slug = decodeURIComponent(segment)
    return /^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*$/u.test(slug) ? slug : null
  } catch {
    return null
  }
}

export function parseForumPath(pathname: string): string | null {
  const match = /^\/([^/]+)$/.exec(pathname)
  return match ? decodeSlug(match[1]) : null
}

export function parseProposeSessionPath(pathname: string): string | null {
  const match = /^\/([^/]+)\/propose$/.exec(pathname)
  return match ? decodeSlug(match[1]) : null
}

export function parseProposalPath(pathname: string): { forumSlug: string; proposalSlug: string } | null {
  const match = /^\/([^/]+)\/([^/]+)$/.exec(pathname)
  if (!match) return null

  const forumSlug = decodeSlug(match[1])
  const proposalSlug = decodeSlug(match[2])
  return forumSlug && proposalSlug && proposalSlug !== 'propose' ? { forumSlug, proposalSlug } : null
}
