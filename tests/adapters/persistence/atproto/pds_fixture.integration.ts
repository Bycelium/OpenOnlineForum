import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startTestPds } from './fixtures/index.ts'

function fetchLocal(input: URL, init?: RequestInit) {
  return fetch(input, { ...init, signal: AbortSignal.timeout(5_000) })
}

test('each local PDS starts with fresh verified accounts, serves only its own repository, and shuts down', { timeout: 60_000 }, async context => {
  const first = await startTestPds()
  context.after(() => first.close())
  const second = await startTestPds()
  context.after(() => second.close())

  assert.equal(new URL(first.service).hostname, '127.0.0.1')
  assert.equal(new URL(second.service).hostname, '127.0.0.1')
  assert.notEqual(first.service, second.service)
  assert.notEqual(first.repoDid, second.repoDid)
  assert.notEqual(first.password, second.password)
  assert.equal(first.accounts.alice.handle, 'alice.example.org')
  assert.equal(first.accounts.bob.handle, 'bob.example.org')
  assert.equal(first.accounts.founder.did, first.repoDid)
  assert.equal(new Set(Object.values(first.accounts).map(account => account.did)).size, 3)

  const login = await fetchLocal(new URL('/xrpc/com.atproto.server.createSession', first.service), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ identifier: first.repoDid, password: first.password }),
  })
  assert.equal(login.status, 200)
  assert.equal((await login.json()).did, first.repoDid)

  const describe = new URL('/xrpc/com.atproto.repo.describeRepo', first.service)
  describe.searchParams.set('repo', first.accounts.alice.handle)
  const description = await fetchLocal(describe)
  assert.equal(description.status, 200)
  const { did, handle, didDoc, handleIsCorrect, collections } = await description.json()
  assert.deepEqual({ did, handle }, first.accounts.alice)
  assert.equal(didDoc.id, did)
  assert.ok(didDoc.alsoKnownAs.includes(`at://${handle}`))
  assert.equal(handleIsCorrect, true)
  assert.deepEqual(collections, [])

  describe.searchParams.set('repo', second.accounts.alice.did)
  const missing = await fetchLocal(describe)
  assert.equal(missing.ok, false)
  await missing.body?.cancel()

  await Promise.all([first.close(), first.close()])
  await assert.rejects(() => fetchLocal(new URL('/xrpc/_health', first.service)))
  const secondHealth = await fetchLocal(new URL('/xrpc/_health', second.service))
  assert.equal(secondHealth.ok, true)
  await secondHealth.body?.cancel()
})
