import type { Identity } from './identity.ts'

export interface Talk {
  readonly id: string
  readonly slug: string
  readonly forumId: string
  readonly title: string
  readonly abstract: string
  readonly format: 'talk'
  readonly author: Identity
  readonly publishedAt: string
}
