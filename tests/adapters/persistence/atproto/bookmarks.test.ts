import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test, type TestContext } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { createAtprotoPersistence } from '../../../../src/adapters/persistence/atproto/index.ts'
import { BookmarkPermissionRequired } from '../../../../src/ports/repositories/bookmark_repository.ts'
import { givenTransport, password, recordUri, repoDid, service, xrpcError } from './transport.ts'

const lexiconNamespace = 'org.openonlineforums'
const collection = `${lexiconNamespace}.bookmark`
const actor = 'did:plc:ewvi7nxzyoun6zhxrhs64oiz'
const author = 'did:plc:ty5uu6oa7erm6zsb3wi5eazv'
const sessionId = '50000000-0000-4000-8000-000000000001'
const forumId = '50000000-0000-4000-8000-000000000002'
const record = { $type: collection, session: recordUri(`${lexiconNamespace}.talk`, sessionId) }
const uri = `at://${actor}/${collection}/${sessionId}`
const entry = { uri, cid: 'current-record', value: record }
const target = { repo: actor, collection, rkey: sessionId }

function setup(t: TestContext) {
  const app = givenTransport()
  const alice = { did: author, handle: 'alice.example.org' }
  app.store(`${lexiconNamespace}.forum`, forumId, {
    $type: `${lexiconNamespace}.forum`, slug: 'research', name: 'Research', createdBy: alice,
  })
  app.store(`${lexiconNamespace}.talk`, sessionId, {
    $type: `${lexiconNamespace}.talk`, slug: 'credit', forum: recordUri(`${lexiconNamespace}.forum`, forumId),
    title: 'Credit', abstract: 'Credit for replication.', author: alice, publishedAt: '2026-12-20T00:00:00.000Z',
    estimatedDurationMinutes: 15, presentationLanguage: 'English', publicationOrder: 1,
  })
  const pds = {
    endpoint: 'https://reader.atproto.test',
    scans: [] as URL[],
    writes: [] as unknown[],
    reads: [] as URL[],
    current: null as object | null,
    scan: (url: URL): Response | Promise<Response> => Response.json({ records: [] }),
    afterWrite: undefined as (() => Response | Promise<Response>) | undefined,
    async request(path: string, init?: RequestInit) {
      const request = new Request(new URL(path, pds.endpoint), init)
      const url = new URL(request.url)
      assert.equal(request.redirect, 'error')
      if (request.method === 'GET') {
        pds.reads.push(url)
        assert.equal(url.pathname, '/xrpc/com.atproto.repo.getRecord')
        assert.deepEqual(Object.fromEntries(url.searchParams), target)
        return pds.current ? Response.json(pds.current) : xrpcError('RecordNotFound')
      }
      const body = await request.json()
      pds.writes.push(body)
      if (url.pathname.endsWith('.createRecord')) {
        pds.current = entry
        return pds.afterWrite?.() ?? Response.json({ uri, cid: entry.cid })
      }
      assert.equal(url.pathname, '/xrpc/com.atproto.repo.deleteRecord')
      pds.current = null
      return pds.afterWrite?.() ?? Response.json({ commit: { cid: 'new-head' } })
    },
    async open(options: Partial<Parameters<typeof createAtprotoPersistence>[0]> = {}) {
      const persistence = await createAtprotoPersistence({
        service, repoDid, password, lexiconNamespace,
        async fetch(input, init) {
          const request = new Request(input, init)
          const url = new URL(request.url)
          if (url.origin === service.origin) return app.fetch(input, init)
          assert.equal(request.redirect, 'error')
          assert.equal(request.headers.has('authorization'), false)
          if (url.origin === 'https://plc.directory') {
            return Response.json({
              id: decodeURIComponent(url.pathname.slice(1)),
              service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: pds.endpoint }],
            })
          }
          pds.scans.push(url)
          return pds.scan(url)
        },
        ...options,
      })
      t.after(() => persistence.close())
      return persistence
    },
  }
  return pds
}

test('load each bookmark from the participant PDS and immediately expose confirmed changes in read-only counts', async t => {
  const pds = setup(t)
  const { bookmarks, interestQueries } = await pds.open()
  assert.equal(await interestQueries.listInterests('missing'), null)
  assert.deepEqual(await interestQueries.listInterests(forumId, author), [{ sessionId, count: 1, interested: true }])
  await bookmarks.setInterest(actor, sessionId, true, pds.request)
  await bookmarks.setInterest(actor, sessionId, true, pds.request)
  assert.deepEqual(await interestQueries.listInterests(forumId), [{ sessionId, count: 2, interested: false }])
  assert.deepEqual(await interestQueries.listInterests(forumId, actor), [{ sessionId, count: 2, interested: true }])
  assert.equal(pds.reads.length, 2)
  assert.deepEqual(pds.writes, [{ ...target, record, validate: false }])
  await bookmarks.setInterest(actor, sessionId, false, pds.request)
  await bookmarks.setInterest(actor, sessionId, false, pds.request)
  assert.deepEqual(pds.writes[1], { ...target, swapRecord: entry.cid })
  assert.equal(pds.writes.length, 2)
  assert.deepEqual(await interestQueries.listInterests(forumId, actor), [{ sessionId, count: 1, interested: false }])
  assert.equal(pds.scans.length, 0)
})

test('recover a lost create or delete response only after confirming the requested state', async t => {
  const pds = setup(t)
  const { bookmarks, interestQueries } = await pds.open()
  pds.afterWrite = () => { throw new Error('Connection closed') }
  await bookmarks.setInterest(actor, sessionId, true, pds.request)
  assert.equal(pds.reads.length, 2)
  pds.afterWrite = () => xrpcError('Unavailable', 503)
  await bookmarks.setInterest(actor, sessionId, false, pds.request)
  assert.equal(pds.reads.length, 4)
  pds.afterWrite = () => {
    pds.current = null
    return Response.json({ uri: 'wrong-repo' })
  }
  await assert.rejects(bookmarks.setInterest(actor, sessionId, true, pds.request))
  assert.deepEqual(await interestQueries.listInterests(forumId, actor), [{ sessionId, count: 1, interested: false }])
})

test('refuse ungranted writes and keep the local PDS restricted to its configured participants', async t => {
  const pds = setup(t)
  const { bookmarks } = await pds.open()
  await assert.rejects(bookmarks.setInterest(actor, sessionId, true), BookmarkPermissionRequired)
  for (const status of [401, 403]) {
    await assert.rejects(bookmarks.setInterest(actor, sessionId, true, async () => xrpcError('Denied', status)),
      BookmarkPermissionRequired)
  }
  const local = await pds.open({ participantClients: new Map() })
  await assert.rejects(local.bookmarks.setInterest(actor, sessionId, true, pds.request), BookmarkPermissionRequired)
  assert.deepEqual(pds.reads, [])
  assert.deepEqual(pds.writes, [])
})

test('refuse to overwrite or delete a different record occupying the deterministic key', async t => {
  const pds = setup(t)
  const { bookmarks } = await pds.open()
  for (const invalid of [
    { ...entry, uri: uri.replace(actor, author) },
    { ...entry, value: { ...record, session: record.session.replace(repoDid, author) } },
    { ...entry, value: { ...record, $type: 'org.example.other' } },
    { ...entry, uri: uri.replace(sessionId, forumId), value: { ...record, session: record.session.replace(sessionId, forumId) } },
    { ...entry, cid: false },
    { ...entry, cid: '' },
  ]) {
    pds.current = invalid
    for (const interested of [true, false]) {
      await assert.rejects(bookmarks.setInterest(actor, sessionId, interested, pds.request))
    }
  }
  assert.deepEqual(pds.writes, [])
})

test('a failed conditional removal preserves the count and a retry checks the replacement CID', async t => {
  const pds = setup(t)
  const { bookmarks, interestQueries } = await pds.open()
  pds.current = entry
  await bookmarks.setInterest(actor, sessionId, true, pds.request)
  pds.afterWrite = () => {
    pds.current = { ...entry, cid: 'replacement' }
    return xrpcError('InvalidSwap')
  }
  await assert.rejects(bookmarks.setInterest(actor, sessionId, false, pds.request))
  assert.deepEqual(await interestQueries.listInterests(forumId, actor), [{ sessionId, count: 2, interested: true }])
  pds.afterWrite = () => Response.json({})
  await bookmarks.setInterest(actor, sessionId, false, pds.request)
  assert.deepEqual(pds.writes, [{ ...target, swapRecord: entry.cid }, { ...target, swapRecord: 'replacement' }])
})

test('concurrent commands for one participant apply in order, including after a failed request', async t => {
  const pds = setup(t)
  const { bookmarks, interestQueries } = await pds.open()
  pds.afterWrite = () => Response.json({ uri })
  await Promise.all([
    assert.rejects(bookmarks.setInterest(actor, sessionId, true, async () => xrpcError('Unavailable', 503))),
    bookmarks.setInterest(actor, sessionId, true, pds.request),
    bookmarks.setInterest(actor, sessionId, true, pds.request),
    bookmarks.setInterest(actor, sessionId, false, pds.request),
  ])
  assert.deepEqual(pds.writes, [{ ...target, record, validate: false }, { ...target, swapRecord: entry.cid }])
  assert.deepEqual(await interestQueries.listInterests(forumId, actor), [{ sessionId, count: 1, interested: false }])
})

async function givenPath(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), 'forum-bookmarks-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  return join(directory, 'appview.sqlite')
}

test('a forum snapshot rebuild preserves participant discovery, scopes records and refreshes against the new PDS', async t => {
  const pds = setup(t)
  const appViewPath = await givenPath(t)
  const original = await pds.open({ appViewPath })
  await original.bookmarks.setInterest(actor, sessionId, true, pds.request)
  original.close()
  await rm(appViewPath)
  pds.scan = () => xrpcError('Unavailable', 503)
  const failed = t.mock.method(console, 'error', () => {})
  const restored = await pds.open({ appViewPath })
  assert.deepEqual(await restored.interestQueries.listInterests(forumId, actor), [{ sessionId, count: 2, interested: true }])
  assert.equal(failed.mock.callCount(), 1)
  assert.equal(pds.scans[0].origin, pds.endpoint)
  assert.equal(pds.scans[0].pathname, '/xrpc/com.atproto.repo.listRecords')
  assert.deepEqual(Object.fromEntries(pds.scans[0].searchParams), { repo: actor, collection })
  restored.close()
  const alternate = await pds.open({ appViewPath, lexiconNamespace: 'org.example.other' })
  assert.equal(pds.scans.length, 1)
  alternate.close()

  pds.endpoint = 'https://migrated.atproto.test'
  pds.scan = () => Response.json({ records: [] })
  const moved = await pds.open({ appViewPath })
  assert.deepEqual(await moved.interestQueries.listInterests(forumId, actor), [{ sessionId, count: 1, interested: false }])
  assert.equal(pds.scans.at(-1)?.origin, pds.endpoint)
  moved.close()

  pds.scan = url => url.searchParams.has('cursor')
    ? Response.json({ records: [entry, entry] })
    : Response.json({ records: [{ ...entry, value: {} }], cursor: 'next' })
  const addedElsewhere = await pds.open({ appViewPath })
  assert.deepEqual(await addedElsewhere.interestQueries.listInterests(forumId, actor), [{ sessionId, count: 2, interested: true }])
  assert.equal(pds.scans.at(-1)?.searchParams.get('cursor'), 'next')
})

test('invalid, partial, or unsafe scans retain the previous result', async t => {
  const logged = t.mock.method(console, 'error', () => {})
  const pds = setup(t)
  const appViewPath = await givenPath(t)
  const original = await pds.open({ appViewPath })
  await original.bookmarks.setInterest(actor, sessionId, true, pds.request)
  original.close()
  for (const malformed of [
    {}, { records: [null] }, { records: [{ ...entry, uri: uri.replace(actor, author) }] },
    { records: [], cursor: 3 }, { records: [], cursor: '' }, { records: [], cursor: 'repeated' },
  ]) {
    pds.scan = () => Response.json(malformed)
    const view = await pds.open({ appViewPath })
    assert.deepEqual(await view.interestQueries.listInterests(forumId, actor), [{ sessionId, count: 2, interested: true }])
    view.close()
  }
  assert.equal(logged.mock.callCount(), 6)
  const calls = pds.scans.length
  pds.endpoint = 'http://127.0.0.1'
  const unsafe = await pds.open({ appViewPath })
  assert.equal(pds.scans.length, calls)
  assert.deepEqual(await unsafe.interestQueries.listInterests(forumId, actor), [{ sessionId, count: 2, interested: true }])
})

test('a participant outage leaves other accounts free to refresh and author bookmarks count only once', async t => {
  const logged = t.mock.method(console, 'error', () => {})
  const pds = setup(t)
  const local = (did: string) => ({
    async get() {
      if (did === 'other') throw new Error('Offline')
      return { records: [{ ...entry, uri: uri.replace(actor, did) }] }
    },
    async write() { throw new Error('Unexpected write') },
  })
  const participantClients = new Map([author, actor, 'other'].map(did => [did, local(did)]))
  const { interestQueries } = await pds.open({ participantClients })
  assert.deepEqual(await interestQueries.listInterests(forumId, actor), [{ sessionId, count: 2, interested: true }])
  assert.deepEqual(await interestQueries.listInterests(forumId, author), [{ sessionId, count: 2, interested: true }])
  assert.equal(logged.mock.callCount(), 1)
})

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { resolve, promise }
}

test('poll every fifteen minutes and discard a stale scan after a command or shutdown', { timeout: 5_000 }, async t => {
  t.mock.timers.enable({ apis: ['setInterval'] })
  const pds = setup(t)
  const view = await pds.open()
  await view.bookmarks.setInterest(actor, sessionId, true, pds.request)
  await view.bookmarks.setInterest(actor, sessionId, false, pds.request)
  const period = 15 * 60_000
  const first = deferred<Response>()
  const started = deferred<void>()
  pds.scan = () => { started.resolve(); return first.promise }
  t.mock.timers.tick(period - 1)
  assert.equal(pds.scans.length, 0)
  t.mock.timers.tick(1)
  await started.promise
  t.mock.timers.tick(period)
  assert.equal(pds.scans.length, 1)
  await view.bookmarks.setInterest(actor, sessionId, true, pds.request)
  first.resolve(Response.json({ records: [] }))
  await setImmediate()
  assert.deepEqual(await view.interestQueries.listInterests(forumId, actor), [{ sessionId, count: 2, interested: true }])

  pds.endpoint = 'https://moved.atproto.test'
  pds.scan = () => Response.json({ records: [] })
  t.mock.timers.tick(period)
  await setImmediate()
  assert.equal(pds.scans.at(-1)?.origin, pds.endpoint)
  assert.deepEqual(await view.interestQueries.listInterests(forumId, actor), [{ sessionId, count: 1, interested: false }])
  const last = deferred<Response>()
  pds.scan = () => last.promise
  t.mock.timers.tick(period)
  await setImmediate()
  view.close()
  last.resolve(Response.json({ records: [entry] }))
  t.mock.timers.tick(period)
  await setImmediate()
  assert.equal(pds.scans.length, 3)
})

test('a first removal of an absent bookmark leaves the account outside the polling registry', async t => {
  const pds = setup(t)
  const appViewPath = await givenPath(t)
  const first = await pds.open({ appViewPath })
  await first.bookmarks.setInterest(actor, sessionId, false, pds.request)
  first.close()
  await pds.open({ appViewPath })
  assert.equal(pds.scans.length, 0)
  assert.deepEqual(pds.writes, [])
})

test('an invalid interest schema closes both databases during initialization', async t => {
  const pds = setup(t)
  const appViewPath = await givenPath(t)
  const db = new DatabaseSync(`${appViewPath}.interests`)
  db.exec('CREATE TABLE bookmarks (id INTEGER PRIMARY KEY)')
  db.close()
  const closed = t.mock.method(DatabaseSync.prototype, 'close')
  await assert.rejects(pds.open({ appViewPath }), /no such column/)
  assert.equal(closed.mock.callCount(), 2)
})

test('a failed replacement transaction rolls back to the last complete participant collection', async t => {
  const logged = t.mock.method(console, 'error', () => {})
  const pds = setup(t)
  const appViewPath = await givenPath(t)
  const original = await pds.open({ appViewPath })
  await original.bookmarks.setInterest(actor, sessionId, true, pds.request)
  original.close()
  const db = new DatabaseSync(`${appViewPath}.interests`)
  db.exec("CREATE TRIGGER fail_scan BEFORE INSERT ON bookmarks BEGIN SELECT RAISE(ABORT, 'Write error'); END")
  db.close()
  pds.scan = () => Response.json({ records: [entry] })
  const reopened = await pds.open({ appViewPath })
  assert.equal(logged.mock.callCount(), 1)
  assert.deepEqual(await reopened.interestQueries.listInterests(forumId, actor), [{ sessionId, count: 2, interested: true }])
})

test('shutdown stops pending scans before they contact additional accounts', async t => {
  const pds = setup(t)
  const release = deferred<void>()
  const local = {
    get: t.mock.fn(async () => { await release.promise; return { records: [] } }),
    async write() { throw new Error('Unexpected write') },
  }
  const participantClients = new Map(['a', 'b', 'c', 'd', 'e'].map(did => [did, local]))
  const view = await pds.open({ participantClients, initialSync: 'background' })
  assert.equal(local.get.mock.callCount(), 4)
  view.close()
  release.resolve()
  await setImmediate()
  assert.equal(local.get.mock.callCount(), 4)
})

test('malformed write acknowledgements require a matching participant record or confirmed absence', async t => {
  const pds = setup(t)
  const { bookmarks, interestQueries } = await pds.open()
  pds.afterWrite = () => {
    pds.current = null
    return Response.json({ uri, cid: 42 })
  }
  await assert.rejects(bookmarks.setInterest(actor, sessionId, true, pds.request))
  pds.current = entry
  await bookmarks.setInterest(actor, sessionId, true, pds.request)
  pds.afterWrite = () => {
    pds.current = entry
    return Response.json({ commit: {} })
  }
  await assert.rejects(bookmarks.setInterest(actor, sessionId, false, pds.request))
  assert.deepEqual(await interestQueries.listInterests(forumId, actor), [{ sessionId, count: 2, interested: true }])
})
