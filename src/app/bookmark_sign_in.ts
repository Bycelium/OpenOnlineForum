export interface BookmarkTarget {
  forumId: string
  sessionId: string
}

export type BookmarkSignIn = BookmarkTarget | string

const bookmarkFragment = /^#bookmark=([a-zA-Z0-9_-]+)$/

export function bookmarkSignInIntent(hash: string): string | undefined {
  return bookmarkFragment.exec(hash)?.[1]
}

export function bookmarkReturnPath(path: string, intent?: string): string {
  return intent ? `${path}#bookmark=${encodeURIComponent(intent)}` : path
}
