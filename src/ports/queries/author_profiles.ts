export type AuthorProfile = {
  readonly displayName?: string
  readonly avatar?: string
}

export type LookupAuthorProfiles = (
  dids: readonly string[],
  signal: AbortSignal,
) => Promise<ReadonlyMap<string, AuthorProfile>>
