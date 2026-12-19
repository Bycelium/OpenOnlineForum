import type { ForumSnapshotStore } from '../src/open_forum/local_forum_repository.ts'
import type { Profile } from '../src/open_forum/model.ts'
import { seed } from './seed_demo.ts'

const demoIds = new Set(seed.profiles.map(profile => profile.id))

export function isDemoProfile(profile: Profile) {
  return demoIds.has(profile.id)
}

export async function resolveLocalProfile(conferences: ForumSnapshotStore, handleInput: string, nameInput: string) {
  const name = nameInput.trim()
  const handle = handleInput.trim().replace(/^@/, '').toLowerCase()
  const labels = handle.split('.')
  if (handle.length > 253 || labels.length < 2 || !/^[a-z]/.test(labels.at(-1)!) ||
    !labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) {
    throw new Error('Enter an ATproto handle such as you.example.org.')
  }
  const matches = (profile: Profile) => profile.handle.toLowerCase() === handle
  let profile = conferences.read().profiles.find(matches)
  if (!profile) {
    if (!name) throw new Error('Enter a display name to create your local profile.')
    const created: Profile = { id: crypto.randomUUID(), name, handle }
    const updated = await conferences.update(current => current.profiles.some(matches)
      ? current
      : { ...current, profiles: [...current.profiles, created] })
    profile = updated.profiles.find(matches)
  }
  if (!profile) throw new Error('The local profile could not be opened.')
  if (isDemoProfile(profile)) throw new Error('Select this example profile under Demo profiles.')
  return profile.id
}
