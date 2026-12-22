import { isValidDid } from '@atproto/syntax'
import type { AuthorProfile, LookupAuthorProfiles } from '../src/ports/queries/author_profiles.ts'
import { blueskyAvatarThumbnail } from './bluesky_avatar.ts'

const maxActors = 25
const profileRequestTimeoutMs = 5000

async function fetchProfiles(dids: readonly string[], signal: AbortSignal): Promise<readonly unknown[]> {
  const url = new URL('https://public.api.bsky.app/xrpc/app.bsky.actor.getProfiles')
  for (const did of dids) url.searchParams.append('actors', did)
  try {
    const requestSignal = AbortSignal.any([signal, AbortSignal.timeout(profileRequestTimeoutMs)])
    const response = await fetch(url, { signal: requestSignal, credentials: 'omit', referrerPolicy: 'no-referrer' })
    if (!response.ok) return []
    const data: unknown = await response.json()
    if (!data || typeof data !== 'object' || !('profiles' in data) || !Array.isArray(data.profiles)) return []
    return data.profiles
  } catch {
    return []
  }
}

export const lookupAuthorProfiles: LookupAuthorProfiles = async (dids, signal) => {
  const authors = [...new Set(dids.filter(isValidDid))]
  const profiles = new Map<string, AuthorProfile>()

  for (let offset = 0; offset < authors.length && !signal.aborted; offset += maxActors) {
    const batch = authors.slice(offset, offset + maxActors)
    const requested = new Set<string>(batch)
    for (const profile of await fetchProfiles(batch, signal)) {
      if (!profile || typeof profile !== 'object') continue
      const { did, displayName: name, avatar: image } = profile as Record<string, unknown>
      if (typeof did !== 'string' || !requested.has(did) || profiles.has(did)) continue

      const displayName = typeof name === 'string' ? name.trim() : ''
      const avatar = blueskyAvatarThumbnail(image)
      if (displayName || avatar) {
        profiles.set(did, { ...(displayName && { displayName }), ...(avatar && { avatar }) })
      }
    }
  }

  return signal.aborted ? new Map() : profiles
}
