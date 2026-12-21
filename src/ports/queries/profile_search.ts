export interface ProfileSuggestion {
  readonly handle: string
  readonly displayName?: string
  readonly avatar?: string
}

export type SearchProfiles = (query: string, signal: AbortSignal) => Promise<readonly ProfileSuggestion[]>
