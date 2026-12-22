import { isValidHandle } from '@atproto/syntax'
import type { ProfileSuggestion, SearchProfiles } from '../src/ports/queries/profile_search.ts'
import { blueskyAvatarThumbnail } from './bluesky_avatar.ts'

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
      const avatar = blueskyAvatarThumbnail(actor.avatar)
      results.push({ handle: actor.handle, ...(displayName ? { displayName } : {}), ...(avatar ? { avatar } : {}) })
      if (results.length === 5) break
    }
    return results
  } catch {
    return []
  }
}
