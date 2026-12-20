export const demoAccounts = [
  { id: 'alice', name: 'Alice', account: { did: 'did:plc:alice', handle: 'alice.example.org' } },
  { id: 'bob', name: 'Bob', account: { did: 'did:plc:bob', handle: 'bob.example.org' } },
] as const

export type DemoAccountId = (typeof demoAccounts)[number]['id']
