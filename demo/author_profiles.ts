import aliceAvatar from './avatars/alice.svg?url'
import bobAvatar from './avatars/bob.svg?url'
import { demoAccounts, type DemoAccountId } from './demo_accounts.ts'
import { lookupAuthorProfiles as lookupPublicAuthorProfiles } from '../client/author_profiles.ts'
import type { AuthorProfile, LookupAuthorProfiles } from '../src/ports/queries/author_profiles.ts'

declare const __DEMO_AUTHOR_DIDS__: {
  readonly alice: string
  readonly bob: string
}

const avatars: Record<DemoAccountId, string> = { alice: aliceAvatar, bob: bobAvatar }
const demoProfiles = new Map<string, AuthorProfile>(demoAccounts.map(({ id, name }) => [
  __DEMO_AUTHOR_DIDS__[id], { displayName: name, avatar: avatars[id] },
]))

export const lookupDemoAuthorProfiles: LookupAuthorProfiles = async (dids, signal) => {
  const profiles = new Map<string, AuthorProfile>()
  const publicDids: string[] = []

  for (const did of dids) {
    const demoProfile = demoProfiles.get(did)
    if (demoProfile) profiles.set(did, demoProfile)
    else publicDids.push(did)
  }

  if (publicDids.length === 0) return profiles

  const publicProfiles = await lookupPublicAuthorProfiles(publicDids, signal)
  for (const [did, profile] of publicProfiles) profiles.set(did, profile)
  return profiles
}
