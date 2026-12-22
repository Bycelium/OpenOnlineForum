export interface SessionInterest {
  readonly sessionId: string
  readonly count: number
  readonly interested: boolean
}

export interface InterestQueries {
  /** Includes each author once. Returns null for an unknown forum. */
  listInterests(forumId: string, viewerDid?: string): Promise<readonly SessionInterest[] | null>
}
