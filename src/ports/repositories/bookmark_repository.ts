export type BookmarkFetch = (path: `/${string}`, init?: RequestInit) => Promise<Response>

export class BookmarkPermissionRequired extends Error {
  constructor() {
    super('Permission to save bookmarks is required.')
  }
}

export interface BookmarkRepository {
  /** Check the participant's current record and confirm the desired state, including retries. */
  setInterest(did: string, sessionId: string, interested: boolean, write?: BookmarkFetch): Promise<void>
}
