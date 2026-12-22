export function sessionsApiPath(forumId: string): string {
  return `/forums/${forumId}/sessions`
}

export function sessionApiPath(forumId: string, sessionId: string): string {
  return `${sessionsApiPath(forumId)}/${sessionId}`
}

export function subscribeApiPath(forumId: string): string {
  return `/forums/${forumId}/subscribe`
}

export function parseForumSubscriptionApiPath(pathname: string): string | null {
  return /^\/forums\/([a-zA-Z0-9_-]+)\/subscribe$/.exec(pathname)?.[1] ?? null
}

export function parseSessionsApiPath(pathname: string): string | null {
  return /^\/forums\/([a-zA-Z0-9_-]+)\/sessions$/.exec(pathname)?.[1] ?? null
}

export function parseSessionApiPath(pathname: string): { forumId: string; sessionId: string } | null {
  const match = /^\/forums\/([a-zA-Z0-9_-]+)\/sessions\/([a-zA-Z0-9_-]+)$/.exec(pathname)
  return match ? { forumId: match[1], sessionId: match[2] } : null
}

export function interestsApiPath(forumId: string): string {
  return `/forums/${forumId}/interests`
}

export function bookmarkApiPath(forumId: string, sessionId: string): string {
  return `${sessionApiPath(forumId, sessionId)}/bookmark`
}

export function parseInterestsApiPath(pathname: string): string | null {
  return /^\/forums\/([a-zA-Z0-9_-]+)\/interests$/.exec(pathname)?.[1] ?? null
}

export function parseBookmarkApiPath(pathname: string) {
  return pathname.endsWith('/bookmark') ? parseSessionApiPath(pathname.slice(0, -'/bookmark'.length)) : null
}
