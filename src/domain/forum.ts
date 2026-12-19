import type { Identity } from './identity.ts'

export interface Forum {
  readonly id: string
  readonly slug: string
  readonly name: string
  readonly description?: string
  readonly createdBy: Identity
}
