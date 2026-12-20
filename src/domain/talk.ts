import type { Account } from './account.ts'

export interface Talk {
  readonly id: string
  readonly slug: string
  readonly forumId: string
  readonly title: string
  readonly abstract: string
  readonly format: 'talk'
  readonly author: Account
  readonly publishedAt: string
}
