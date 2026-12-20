import type { Account } from '../src/domain/account.ts'

export interface DemoAccounts {
  readonly alice: Account
  readonly bob: Account
  readonly founder: Account
}

export const offlineDemoAccounts: DemoAccounts = {
  alice: { did: 'did:plc:alice', handle: 'alice.example.org' },
  bob: { did: 'did:plc:bob', handle: 'bob.example.org' },
  founder: { did: 'did:plc:demo-founder', handle: 'demo-founder.example.org' },
}

export const demoAccounts = [
  { id: 'alice', name: 'Alice', account: offlineDemoAccounts.alice },
  { id: 'bob', name: 'Bob', account: offlineDemoAccounts.bob },
] as const

export type DemoAccountId = (typeof demoAccounts)[number]['id']
