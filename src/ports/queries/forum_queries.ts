export interface ForumView {
  readonly id: string
  readonly slug: string
  readonly name: string
  readonly description?: string
  readonly createdBy: { readonly did: string; readonly handle: string }
}

export interface ForumQueries {
  /** Returns all forums ordered alphabetically by name. */
  listForums(): Promise<readonly ForumView[]>
  findForumBySlug(slug: string): Promise<ForumView | null>
  findForumByName(name: string): Promise<ForumView | null>
}
