import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { rm } from 'node:fs/promises'

const directory = process.argv[2]
assert.ok(process.send && directory, 'Start the local PDS using startTestPds().')
const stopping = new AbortController()
const stop = () => stopping.abort()
const shutdown = once(stopping.signal, 'abort')
process.once('disconnect', stop)
process.once('SIGINT', stop)
process.once('SIGTERM', stop)

try {
  const { TestNetworkNoAppView } = await import('@atproto/dev-env')
  await using network = await TestNetworkNoAppView.create({
    pds: { serviceHandleDomains: ['.example.org'] },
  })
  const service = `http://127.0.0.1:${network.pds.port}`
  assert.equal(network.pds.server.server.address().address, '127.0.0.1')
  const seed = network.getSeedClient()
  const password = randomUUID()
  const accounts = {}
  const participantPasswords = {}

  for (const [name, handle] of [
    ['alice', 'alice.example.org'],
    ['bob', 'bob.example.org'],
    ['founder', 'openonlineforums.example.org'],
  ]) {
    const accountPassword = name === 'founder' ? password : randomUUID()
    const { did } = await seed.createAccount(name, {
      handle,
      email: `${name}@example.org`,
      password: accountPassword,
    })
    const identityUrl = new URL(`/${did}`, network.plc.url)
    const response = await fetch(identityUrl, { signal: AbortSignal.timeout(5_000) })
    assert.ok(response.ok, `The local PLC did not resolve ${handle}.`)
    const document = await response.json()
    assert.equal(document.id, did)
    assert.ok(document.alsoKnownAs.includes(`at://${handle}`))
    assert.ok(document.service.some(entry =>
      entry.id === '#atproto_pds' && entry.serviceEndpoint === network.pds.ctx.cfg.service.publicUrl,
    ))
    accounts[name] = { did, handle }
    if (name !== 'founder') participantPasswords[did] = accountPassword
  }

  if (!stopping.signal.aborted && process.connected) {
    await new Promise((resolve, reject) => process.send({
      service,
      repoDid: accounts.founder.did,
      password,
      accounts,
      participantPasswords,
    }, error => error ? reject(error) : resolve()))
  }
  await shutdown
} finally {
  process.off('disconnect', stop)
  process.off('SIGINT', stop)
  process.off('SIGTERM', stop)
  if (process.connected) process.disconnect()
  await rm(directory, { recursive: true, force: true })
}
