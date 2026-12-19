export const demoAccounts = [
  { id: 'alice', name: 'Alice', identity: { did: 'did:plc:alice', handle: 'alice.example.org' } },
  { id: 'bob', name: 'Bob', identity: { did: 'did:plc:bob', handle: 'bob.example.org' } },
] as const

export type DemoAccountId = (typeof demoAccounts)[number]['id']
