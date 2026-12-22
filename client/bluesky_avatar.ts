export function blueskyAvatarThumbnail(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  try {
    const url = new URL(value)
    if (url.origin !== 'https://cdn.bsky.app' || url.username || url.password) return undefined
    if (url.pathname.startsWith('/img/avatar/plain/')) {
      url.pathname = url.pathname.replace('/img/avatar/plain/', '/img/avatar_thumbnail/plain/')
      return url.href
    }
    return value
  } catch {
    return undefined
  }
}
