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

export function addSessionPath(forumSlug: string): string {
  return `${forumPath(forumSlug)}/propose`
}

export function sessionPath(forumSlug: string, sessionSlug: string): string {
  return `${forumPath(forumSlug)}/${encodeURIComponent(sessionSlug)}`
}

export function safeSignInReturnPath(path: string | null): string {
  if (!path || path.trim() !== path) return '/'
  if (path === createForumPath) return createForumPath

  const editorForum = parseAddSessionPath(path)
  if (editorForum && !reservedForumSlugs.has(editorForum)) return addSessionPath(editorForum)

  const session = parseSessionPath(path)
  if (session && !reservedForumSlugs.has(session.forumSlug)) {
    return sessionPath(session.forumSlug, session.sessionSlug)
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

export function parseAddSessionPath(pathname: string): string | null {
  const match = /^\/([^/]+)\/propose$/.exec(pathname)
  return match ? decodeSlug(match[1]) : null
}

export function parseSessionPath(pathname: string): { forumSlug: string; sessionSlug: string } | null {
  const match = /^\/([^/]+)\/([^/]+)$/.exec(pathname)
  if (!match) return null

  const forumSlug = decodeSlug(match[1])
  const sessionSlug = decodeSlug(match[2])
  return forumSlug && sessionSlug && sessionSlug !== 'propose' ? { forumSlug, sessionSlug } : null
}
