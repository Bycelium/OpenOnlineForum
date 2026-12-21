import { isValidHandle } from '@atproto/syntax'
import type { ProfileSuggestion, SearchProfiles } from '../src/ports/queries/profile_search.ts'

function avatarUrl(value: unknown): string | undefined {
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

export const searchProfiles: SearchProfiles = async (query, signal) => {
  try {
    const url = new URL('https://public.api.bsky.app/xrpc/app.bsky.actor.searchActorsTypeahead')
    url.searchParams.set('q', query)
    url.searchParams.set('limit', '5')
    const response = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' })
    if (!response.ok) return []
    const data: unknown = await response.json()
    if (!data || typeof data !== 'object' || !('actors' in data) || !Array.isArray(data.actors)) return []
    const results: ProfileSuggestion[] = []
    for (const actor of data.actors) {
      if (!actor || typeof actor !== 'object' || typeof actor.handle !== 'string' ||
        !isValidHandle(actor.handle) || actor.handle.toLowerCase() === 'handle.invalid') continue
      const displayName = typeof actor.displayName === 'string' && actor.displayName.trim() ? actor.displayName : undefined
      const avatar = avatarUrl(actor.avatar)
      results.push({ handle: actor.handle, ...(displayName ? { displayName } : {}), ...(avatar ? { avatar } : {}) })
      if (results.length === 5) break
    }
    return results
  } catch {
    return []
  }
}
