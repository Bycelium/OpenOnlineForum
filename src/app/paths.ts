import { reservedForumSlugs } from '../domain/slug.ts'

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

export function safeSignInReturnPath(path: string | null): string {
  if (!path || path.trim() !== path) return '/'
  if (path === createForumPath) return createForumPath

  const editorForum = parseProposeSessionPath(path)
  if (editorForum && !reservedForumSlugs.has(editorForum)) return proposeSessionPath(editorForum)

  const proposal = parseProposalPath(path)
  if (proposal && !reservedForumSlugs.has(proposal.forumSlug)) {
    return proposalPath(proposal.forumSlug, proposal.proposalSlug)
  }

  const forum = parseForumPath(path)
  return forum && !reservedForumSlugs.has(forum) ? forumPath(forum) : '/'
}

function decodeSlug(segment: string): string | null {
  try {
    const slug = decodeURIComponent(segment)
    const match = /^[\p{L}\p{M}\p{N}]+(?:-[\p{L}\p{M}\p{N}]+)*/u.exec(slug)
    return match?.[0] === slug ? slug : null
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
