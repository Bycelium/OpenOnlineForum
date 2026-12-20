import type { Account } from './account.ts'

export interface Forum {
  readonly id: string
  readonly slug: string
  readonly name: string
  readonly description?: string
  readonly createdBy: Account
}
