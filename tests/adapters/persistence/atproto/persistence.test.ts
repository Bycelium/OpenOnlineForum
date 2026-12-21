import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { test, type TestContext } from 'node:test'
import { setImmediate } from 'node:timers/promises'
import { createAtprotoPersistence } from '../../../../src/adapters/persistence/atproto/index.ts'
import { AppViewUnavailable } from '../../../../src/ports/persistence.ts'
import { forumCollection, givenTransport, password, recordUri, repoDid, service, talkCollection, xrpcError } from './transport.ts'

const alice = { did: 'did:plc:alice', handle: 'alice.example.org' }
const bob = { did: 'did:plc:bob', handle: 'bob.example.org' }
const mainId = '50000000-0000-4000-8000-000000000001'
const secondId = '40000000-0000-4000-8000-000000000002'
const thirdId = '30000000-0000-4000-8000-000000000003'
const missingId = '20000000-0000-4000-8000-000000000004'
const mainForum = { id: mainId, name: 'Éco Science', createdBy: alice }
const matchingForum = { id: secondId, name: 'E\u0301co   science', createdBy: bob }
const differentForum = { id: secondId, name: 'Éco-Science', createdBy: bob, description: 'Nature' }
const savedForum = { ...mainForum, slug: 'éco-science' }
const mainRecord = { $type: forumCollection, slug: savedForum.slug, name: mainForum.name, createdBy: alice }
const mainTalk = {
  id: mainId,
  forumId: mainId,
  title: 'Propose',
  abstract: 'What we can share',
  estimatedDurationMinutes: 15,
  presentationLanguage: 'English',
  format: 'talk' as const,
  author: bob,
  publishedAt: '2026-12-20T00:00:00.000Z',
}
const mainTalkRecord = {
  $type: talkCollection,
  slug: 'propose-2',
  forum: recordUri(forumCollection, mainId),
  title: mainTalk.title,
  abstract: mainTalk.abstract,
  estimatedDurationMinutes: mainTalk.estimatedDurationMinutes,
  presentationLanguage: mainTalk.presentationLanguage,
  author: mainTalk.author,
  publishedAt: mainTalk.publishedAt,
  publicationOrder: 1,
}
const correction = {
  title: 'Comparing methods',
  abstract: 'Compare published measurements.',
  estimatedDurationMinutes: 18,
  presentationLanguage: 'English and français',
  editedAt: '2026-12-21T00:00:00.000Z',
}

test('the public query ports browse a confirmed forum and talk without contacting the PDS', async t => {
  const { pds, repository } = await givenPersistence(t)
  await repository.forums.addForum(mainForum)
  await repository.sessions.addSession(mainTalk)
  const callsBeforeBrowsing = pds.calls.length
  pds.intercept = () => xrpcError('Unavailable', 503)

  assert.deepEqual(await repository.forumQueries.listForums(), [savedForum])
  assert.deepEqual(await repository.forumQueries.findForumBySlug(savedForum.slug), savedForum)
  assert.deepEqual(await repository.forumQueries.findForumByName(matchingForum.name), savedForum)
  assert.equal((await repository.sessionQueries.listSessions(mainId))?.[0].id, mainId)
  assert.equal((await repository.sessionQueries.readSession(mainId, mainId))?.session.abstract, mainTalk.abstract)
  assert.equal(pds.calls.length, callsBeforeBrowsing)
})

async function openPersistence(t: TestContext, options: Partial<Parameters<typeof createAtprotoPersistence>[0]>) {
  const repository = await createAtprotoPersistence({ service, repoDid, password, ...options })
  t.after(() => repository.close())
  return repository
}

async function givenPersistence(t: TestContext, pds = givenTransport()) {
  const repository = await openPersistence(t, { fetch: pds.fetch })
  return { pds, repository }
}

async function givenPublishedTalk(t: TestContext) {
  const pds = givenTransport()
  pds.store(forumCollection, mainId, mainRecord)
  pds.store(talkCollection, mainId, mainTalkRecord)
  const { repository } = await givenPersistence(t, pds)
  return { pds, repository, session: { ...mainTalk, slug: mainTalkRecord.slug } }
}

test('each adapter uses its own collection names and validates custom Lexicon records', async t => {
  const { pds, repository } = await givenPersistence(t)
  const lexiconNamespace = 'org.openonlineforums'
  const hosted = await openPersistence(t, { fetch: pds.fetch, lexiconNamespace })
  assert.deepEqual(await hosted.forums.addForum(mainForum), { ok: true, value: savedForum })
  await hosted.sessions.addSession(mainTalk)
  assert.deepEqual(pds.writes.map(({ collection, record }) => [collection, record.$type]), [
    [`${lexiconNamespace}.forum`, `${lexiconNamespace}.forum`],
    [`${lexiconNamespace}.talk`, `${lexiconNamespace}.talk`],
  ])
  assert.equal(pds.writes[1].record.forum, recordUri(`${lexiconNamespace}.forum`, mainId))
  assert.equal(await repository.forums.loadForum(mainId), null)
  assert.deepEqual(await hosted.sessionQueries.readSession(mainId, mainId),
    { forum: savedForum, session: { ...mainTalk, slug: 'propose-2' } })

  pds.store(`${lexiconNamespace}.talk`, mainId, { ...pds.writes[1].record, author: { ...bob, did: 'invalid' } })
  await assert.rejects(hosted.sessions.loadSession(mainId, mainId), /Invalid record/)
  assert.equal((await hosted.sessionQueries.readSession(mainId, mainId))?.session.author.did, bob.did)
})

function deferredSignal() {
  let resolve!: () => void
  const promise = new Promise<void>(done => { resolve = done })
  return { promise, resolve }
}

async function until(condition: () => boolean | Promise<boolean>) {
  for (let attempt = 0; attempt < 100; attempt++) {
    if (await condition()) return
    await setImmediate()
  }
  assert.fail('The AppView did not reach the expected state.')
}

test('return an unavailable public view and reject writes while a background bootstrap is in flight', async t => {
  const pds = givenTransport()
  pds.store(forumCollection, mainId, mainRecord)
  const exporting = deferredSignal()
  const releaseExport = deferredSignal()
  pds.intercept = async url => {
    if (url.pathname.endsWith('.getRepo')) {
      exporting.resolve()
      await releaseExport.promise
    }
  }

  const repository = await openPersistence(t, { fetch: pds.fetch, initialSync: 'background' })
  await exporting.promise
  await assert.rejects(repository.forumQueries.listForums(), AppViewUnavailable)
  await assert.rejects(repository.forums.loadForum(mainId), AppViewUnavailable)
  await assert.rejects(repository.sessions.loadSession(mainId, mainId), AppViewUnavailable)
  await assert.rejects(repository.forums.addForum(differentForum), AppViewUnavailable)
  assert.equal(pds.writes.length, 0)
  releaseExport.resolve()
  await until(() => repository.forumQueries.listForums().then(rows => rows.length === 1, () => false))
  assert.deepEqual(await repository.forumQueries.listForums(), [savedForum])
})

test('retry a failed first export with backoff and stop after repairing the view', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const logged = t.mock.method(console, 'error', () => {})
  const pds = givenTransport()
  pds.store(forumCollection, mainId, mainRecord)
  pds.intercept = url => url.pathname.endsWith('.getRepo') ? xrpcError('Unavailable', 503) : undefined
  const { repository } = await givenPersistence(t, pds)
  await assert.rejects(repository.forumQueries.listForums(), AppViewUnavailable)
  assert.equal(logged.mock.callCount(), 1)
  t.mock.timers.tick(1_000)
  await until(() => logged.mock.callCount() === 2)
  pds.intercept = undefined
  t.mock.timers.tick(1_999)
  await assert.rejects(repository.forumQueries.listForums(), AppViewUnavailable)
  t.mock.timers.tick(1)
  await until(() => repository.forumQueries.listForums().then(rows => rows.length === 1, () => false))
  const repairedCalls = pds.calls.length
  t.mock.timers.tick(30_000)
  await setImmediate()
  assert.equal(pds.calls.length, repairedCalls)
})

test('reject an export from a different head or with a malformed OOF record', async t => {
  const logged = t.mock.method(console, 'error', () => {})
  const pds = givenTransport()
  pds.intercept = url => {
    if (!url.pathname.endsWith('.getRepo')) return
    pds.store(forumCollection, mainId, mainRecord)
    pds.intercept = undefined
  }
  const { repository: changed } = await givenPersistence(t, pds)
  await assert.rejects(changed.forumQueries.listForums(), AppViewUnavailable)

  for (const $type of [talkCollection, `lex:${forumCollection}`, undefined]) {
    pds.store(forumCollection, mainId, { ...mainRecord, $type })
    const { repository: malformed } = await givenPersistence(t, pds)
    await assert.rejects(malformed.forumQueries.listForums(), AppViewUnavailable)
  }
  assert.equal(logged.mock.callCount(), 4)
})

test('reconcile an uncertain write without downloading the unchanged snapshot', async t => {
  const { pds, repository } = await givenPublishedTalk(t)
  pds.intercept = url => url.pathname.endsWith('.createRecord') ? xrpcError('Unavailable', 503) : undefined
  await assert.rejects(repository.forums.addForum(differentForum), /createRecord \(503\)/)
  await until(() => pds.calls.filter(call => call.method.endsWith('.getLatestCommit')).length === 3)
  await setImmediate()
  assert.equal(pds.calls.filter(call => call.method.endsWith('.getRepo')).length, 1)
  assert.deepEqual(await repository.forumQueries.listForums(), [savedForum])
})

function failLocalSaves(t: TestContext, failures: number) {
  const exec = DatabaseSync.prototype.exec
  t.mock.method(DatabaseSync.prototype, 'exec', function (this: DatabaseSync, sql: string) {
    if (sql === 'BEGIN IMMEDIATE' && failures > 0) {
      failures--
      throw new Error('Cannot update local view')
    }
    exec.call(this, sql)
  })
}

test('retry a transient local save and show the confirmed write immediately', async t => {
  const logged = t.mock.method(console, 'error', () => {})
  const { pds, repository } = await givenPersistence(t)
  failLocalSaves(t, 1)

  assert.deepEqual(await repository.forums.addForum(mainForum), { ok: true, value: savedForum })
  assert.deepEqual(await repository.forumQueries.listForums(), [savedForum])
  assert.equal(pds.writes.length, 1)
  assert.equal(pds.calls.filter(call => call.method.endsWith('.getRepo')).length, 1)
  assert.equal(logged.mock.callCount(), 0)
})

test('return PDS confirmation after both local save attempts fail and repair the projection', async t => {
  const logged = t.mock.method(console, 'error', () => {})
  const { pds, repository } = await givenPersistence(t)
  failLocalSaves(t, 2)
  const releaseExport = deferredSignal()
  pds.intercept = async url => {
    if (url.pathname.endsWith('.getRepo')) await releaseExport.promise
  }
  assert.deepEqual(await repository.forums.addForum(mainForum), { ok: true, value: savedForum })
  assert.deepEqual(await repository.forumQueries.listForums(), [])
  assert.equal(pds.writes.length, 1)
  assert.equal(logged.mock.callCount(), 1)
  releaseExport.resolve()
  await until(async () => (await repository.forumQueries.listForums()).length === 1)
  assert.deepEqual(await repository.forumQueries.listForums(), [savedForum])
})

test('show a confirmed write with an incomplete receipt and rebuild its checkpoint', async t => {
  const { pds, repository } = await givenPersistence(t)
  pds.afterWrite = ({ uri, cid }) => Response.json({ uri, cid, commit: { cid: '' } })
  assert.deepEqual(await repository.forums.addForum(mainForum), { ok: true, value: savedForum })
  assert.deepEqual(await repository.forumQueries.listForums(), [savedForum])
  await until(() => pds.calls.filter(call => call.method.endsWith('.getRepo')).length === 2)
  assert.ok(!pds.calls.some(call => call.method.endsWith('.getRecord')))
})

test('an immediate repair after a confirmed write cancels the older retry', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const logged = t.mock.method(console, 'error', () => {})
  const { pds, repository } = await givenPersistence(t)
  let writeFailed = false
  pds.intercept = url => {
    if (url.pathname.endsWith('.createRecord')) {
      writeFailed = true
      return xrpcError('Unavailable', 503)
    }
    if (writeFailed && url.pathname.endsWith('.getLatestCommit')) return xrpcError('Unavailable', 503)
  }
  await assert.rejects(repository.forums.addForum(mainForum), /createRecord \(503\)/)
  await until(() => logged.mock.callCount() === 1)
  pds.intercept = undefined
  pds.afterWrite = ({ uri, cid }) => Response.json({ uri, cid })
  assert.deepEqual(await repository.forums.addForum(mainForum), { ok: true, value: savedForum })
  await until(() => pds.calls.filter(call => call.method.endsWith('.getRepo')).length === 2)
  await setImmediate()
  const repairedCalls = pds.calls.length
  t.mock.timers.tick(1_000)
  await setImmediate()
  assert.equal(pds.calls.length, repairedCalls)
})

test('close during a confirmed write without attempting a local save or starting queued work', async t => {
  const { pds, repository } = await givenPersistence(t)
  const checkingReceipt = deferredSignal()
  const releaseReceipt = deferredSignal()
  pds.afterWrite = () => xrpcError('Unavailable', 503)
  pds.intercept = async url => {
    if (url.pathname.endsWith('.getRecord')) {
      checkingReceipt.resolve()
      await releaseReceipt.promise
    }
  }
  const first = repository.forums.addForum(mainForum)
  await checkingReceipt.promise
  const second = assert.rejects(repository.forums.addForum(differentForum), AppViewUnavailable)
  repository.close()
  releaseReceipt.resolve()
  assert.deepEqual(await first, { ok: true, value: savedForum })
  await second
  await setImmediate()
  assert.equal(pds.writes.length, 1)
  assert.equal(pds.calls.filter(call => call.method.endsWith('.getRepo')).length, 1)
})

test('close cancels recovery when an in-flight snapshot request eventually fails', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const logged = t.mock.method(console, 'error', () => {})
  const pds = givenTransport()
  const release = deferredSignal()
  const exporting = deferredSignal()
  pds.intercept = async url => {
    if (url.pathname.endsWith('.getRepo')) {
      exporting.resolve()
      await release.promise
      return xrpcError('Unavailable', 503)
    }
  }
  const repository = await openPersistence(t, { fetch: pds.fetch, initialSync: 'background' })
  await exporting.promise
  repository.close()
  release.resolve()
  await setImmediate()
  t.mock.timers.tick(30_000)
  await setImmediate()
  assert.equal(logged.mock.callCount(), 0)
  assert.deepEqual(pds.calls.map(call => call.method), ['com.atproto.sync.getLatestCommit', 'com.atproto.sync.getRepo'])
})

test('write permanent forums and restore the ordered directory from a PDS export', async t => {
  const { pds, repository } = await givenPersistence(t)
  const privateDraft = {
    ...mainForum,
    createdBy: { ...alice, email: 'private@example.org' },
    password,
  }
  assert.deepEqual(await repository.forums.addForum(privateDraft), { ok: true, value: savedForum })
  assert.deepEqual(pds.writes[0].record, mainRecord)
  assert.deepEqual(await repository.forums.addForum(matchingForum), { ok: false, forum: savedForum })
  const secondForum = { ...differentForum, slug: 'éco-science-2' }
  assert.deepEqual(await repository.forums.addForum(differentForum), { ok: true, value: secondForum })
  const reservedForum = { id: thirdId, name: 'API', createdBy: bob }
  const thirdForum = { ...reservedForum, slug: 'api-2' }
  assert.deepEqual(await repository.forums.addForum(reservedForum), { ok: true, value: thirdForum })

  const fresh = await openPersistence(t, { service: service.href, fetch: pds.fetch })
  assert.deepEqual(await fresh.forumQueries.listForums(), [thirdForum, savedForum, secondForum]
    .sort((left, right) => left.name.localeCompare(right.name)))
  assert.deepEqual(await fresh.forumQueries.findForumBySlug('éco-science-2'), secondForum)
  assert.equal(await fresh.forumQueries.findForumBySlug('missing'), null)
  assert.deepEqual(await fresh.forumQueries.findForumByName(matchingForum.name), savedForum)
  assert.equal(await fresh.forumQueries.findForumByName('missing'), null)
  assert.deepEqual(await fresh.forums.loadForum(mainId), savedForum)
  assert.equal(await fresh.forums.loadForum(missingId), null)
  assert.equal(await fresh.forums.loadForum('missing'), null)
  assert.equal(pds.calls.filter(call => call.method.endsWith('.createSession')).length, 1)
  assert.ok(pds.calls.some(call => call.url.searchParams.has('cursor')))
})

test('persist talk attribution, forum URI and tie order, and expose session details and summaries', async t => {
  const pds = givenTransport()
  pds.store(forumCollection, mainId, mainRecord)
  pds.store(forumCollection, secondId, { ...mainRecord, slug: 'second-forum', name: 'Second Forum' })
  const { repository } = await givenPersistence(t, pds)
  assert.deepEqual(await repository.sessions.addSession({
    ...mainTalk, author: { ...bob, email: 'private@example.org' }, audit: 'private audit', editedAt: correction.editedAt,
  } as typeof mainTalk), { ...mainTalk, slug: 'propose-2' })
  assert.deepEqual(pds.writes[0].record, mainTalkRecord)
  assert.deepEqual(await repository.sessions.addSession({ ...mainTalk, id: secondId }),
    { ...mainTalk, id: secondId, slug: 'propose-3' })
  assert.equal(pds.writes[1].record.publicationOrder, 2)
  assert.deepEqual(await repository.sessions.addSession({ ...mainTalk, id: thirdId, forumId: secondId }),
    { ...mainTalk, id: thirdId, forumId: secondId, slug: 'propose-2' })
  assert.equal(pds.writes[2].record.publicationOrder, 1)
  const laterTalk = { ...mainTalk, id: missingId, title: 'Another topic', publishedAt: '2026-12-24T00:00:00.000Z' }
  await repository.sessions.addSession(laterTalk)

  const fresh = await openPersistence(t, { fetch: pds.fetch })
  const sessions = await fresh.sessionQueries.listSessions(mainId)
  const { id, title, format, author, publishedAt } = mainTalk
  assert.deepEqual(sessions, [
    { id: missingId, slug: 'another-topic', title: 'Another topic', format, author, publishedAt: laterTalk.publishedAt },
    { id: secondId, slug: 'propose-3', title, format, author, publishedAt },
    { id, slug: 'propose-2', title, format, author, publishedAt },
  ])
  assert.deepEqual(await fresh.sessionQueries.readSession(mainId, mainId),
    { forum: savedForum, session: { ...mainTalk, slug: 'propose-2' } })
  assert.equal(await fresh.sessionQueries.readSession(secondId, mainId), null)
  assert.equal(await fresh.sessionQueries.readSession(mainId, '10000000-0000-4000-8000-000000000003'), null)
  assert.equal(await fresh.sessionQueries.readSession(missingId, mainId), null)
  assert.equal(await fresh.sessionQueries.listSessions(missingId), null)
  await assert.rejects(repository.sessions.addSession({ ...mainTalk, forumId: missingId }), /forum/i)
})

test('edit a talk at the same record key and keep its publication metadata', async t => {
  const { pds, repository, session } = await givenPublishedTalk(t)
  assert.deepEqual(await repository.sessions.loadSession(mainId, mainId), session)
  assert.equal(await repository.sessions.loadSession(secondId, mainId), null)
  assert.equal(await repository.sessions.loadSession(mainId, missingId), null)
  await repository.sessions.addSession({ ...mainTalk, id: secondId })

  assert.deepEqual(await repository.sessions.updateSession(session, correction), { ...session, ...correction })
  const { collection, rkey, record } = pds.writes[1]
  assert.deepEqual({ collection, rkey, record }, {
    collection: talkCollection, rkey: mainId, record: { ...mainTalkRecord, ...correction },
  })
  const fresh = await openPersistence(t, { fetch: pds.fetch })
  assert.deepEqual(await fresh.sessionQueries.readSession(mainId, mainId), {
    forum: savedForum, session: { ...session, ...correction },
  })
  const summaries = await fresh.sessionQueries.listSessions(mainId)
  assert.ok(summaries)
  assert.deepEqual(summaries.map(item => item.id), [secondId, mainId])
  assert.equal(summaries[1].title, correction.title)
  assert.equal(Object.hasOwn(summaries[1], 'editedAt'), false)
  assert.equal(Object.hasOwn(summaries[1], 'estimatedDurationMinutes'), false)
  assert.equal(Object.hasOwn(summaries[1], 'presentationLanguage'), false)
})

test('retry unrelated commits and reject stale edits, including those that produce the same content', async t => {
  const { pds, repository, session } = await givenPublishedTalk(t)
  pds.beforeWrite = () => {
    pds.beforeWrite = undefined
    pds.store(forumCollection, secondId, { ...mainRecord, slug: 'other-forum' })
  }
  const edited = await repository.sessions.updateSession(session, correction)
  assert.ok(edited)
  assert.equal(pds.writes.length, 2)
  assert.deepEqual(pds.writes[1].record, pds.writes[0].record)

  const newer = { ...correction, abstract: 'Include the field notes.', editedAt: '2026-12-22T00:00:00.000Z' }
  pds.beforeWrite = () => {
    pds.beforeWrite = undefined
    pds.store(talkCollection, mainId, { ...mainTalkRecord, ...newer })
  }
  assert.equal(await repository.sessions.updateSession(edited, newer), null)
  assert.equal(await repository.sessions.updateSession(edited, correction), null)
  assert.deepEqual(await repository.sessions.loadSession(mainId, mainId), { ...session, ...newer })
  assert.equal(pds.writes.length, 3)
  assert.equal(await repository.sessions.updateSession({ ...session, id: missingId }, correction), null)
})

test('reconcile an uncertain edit from the record in the PDS', async t => {
  const { pds, repository, session } = await givenPublishedTalk(t)
  pds.expireAccess = true
  pds.intercept = url => url.pathname.endsWith('.applyWrites') ? xrpcError('Unavailable', 503) : undefined
  await assert.rejects(repository.sessions.updateSession(session, correction), /applyWrites \(503\)/)
  assert.deepEqual(await repository.sessions.loadSession(mainId, mainId), session)

  pds.intercept = undefined
  pds.afterWrite = () => xrpcError('Unavailable', 503)
  assert.deepEqual(await repository.sessions.updateSession(session, correction), { ...session, ...correction })
  assert.equal(pds.calls.filter(call => call.method.endsWith('.refreshSession')).length, 1)
})

test('recheck names and slugs after a concurrent commit and keep the same record key', async t => {
  const { pds, repository } = await givenPersistence(t)
  pds.beforeWrite = () => {
    pds.beforeWrite = undefined
    pds.store(forumCollection, secondId, { ...mainRecord, name: differentForum.name })
  }
  assert.deepEqual(await repository.forums.addForum(mainForum), {
    ok: true, value: { ...savedForum, slug: 'éco-science-2' },
  })
  assert.deepEqual(pds.writes.map(write => write.rkey), [mainId, mainId])
  assert.deepEqual(pds.writes.map(write => write.record.slug), ['éco-science', 'éco-science-2'])

  pds.beforeWrite = () => {
    pds.beforeWrite = undefined
    pds.store(forumCollection, missingId, { ...mainRecord, name: 'A new forum', slug: 'a-new-forum' })
  }
  assert.deepEqual(await repository.forums.addForum({ ...mainForum, id: thirdId, name: 'A new forum' }),
    { ok: false, forum: { ...savedForum, id: missingId, name: 'A new forum', slug: 'a-new-forum' } })
  assert.equal(pds.writes.length, 3)
})

test('bound write retries when the repository keeps changing', async t => {
  const { pds, repository } = await givenPersistence(t)
  pds.beforeWrite = () => pds.store(talkCollection, secondId, mainTalkRecord)
  await assert.rejects(repository.forums.addForum(mainForum), /kept changing/)
  assert.ok(pds.writes.length > 1 && pds.writes.length <= 10)
  assert.equal(await repository.forums.loadForum(mainId), null)
})

test('recover an uncertain create by looking up the attempted record by ID', async t => {
  const { pds, repository } = await givenPersistence(t)
  pds.afterWrite = () => { throw new Error('Connection closed after storing the record') }
  assert.deepEqual(await repository.forums.addForum(mainForum), { ok: true, value: savedForum })
  pds.afterWrite = () => new Response(null, { status: 503 })
  assert.deepEqual(await repository.sessions.addSession(mainTalk), { ...mainTalk, slug: 'propose-2' })
  assert.equal(pds.writes.length, 2)
})

test('reject an uncertain create when the record is absent or has different data', async t => {
  const { pds, repository } = await givenPersistence(t)
  pds.intercept = url => url.pathname.endsWith('.createRecord') ? xrpcError(password, 503) : undefined
  await assert.rejects(repository.forums.addForum(mainForum), error => !String(error).includes(password))
  pds.intercept = undefined
  pds.afterWrite = record => {
    record.value = { ...record.value, name: 'Unrelated data at the same key' }
    return new Response(null, { status: 503 })
  }
  await assert.rejects(repository.forums.addForum(mainForum))
})

test('refresh expired write credentials and keep them out of public requests', async t => {
  const { pds, repository } = await givenPersistence(t)
  pds.expireAccess = true
  const created = await repository.forums.addForum(mainForum)
  assert.equal(created.ok, true)
  assert.equal(pds.calls.filter(call => call.method.endsWith('.refreshSession')).length, 1)
  assert.deepEqual(pds.writes.map(write => write.rkey), [mainId, mainId])
  assert.deepEqual(await repository.forumQueries.listForums(), [savedForum])
  const reads = pds.calls.filter(call => /\.(getLatestCommit|getRecord|listRecords)$/.test(call.method))
  assert.ok(reads.length > 0)
  assert.ok(reads.every(call => call.authorization === null))
})

test('report PDS errors other than RecordNotFound and reject malformed records', async t => {
  const { pds, repository } = await givenPersistence(t)
  pds.intercept = url => url.pathname.endsWith('.getRecord') ? xrpcError('RepoNotFound', 404) : undefined
  await assert.rejects(repository.forums.loadForum(mainId))
  pds.intercept = undefined
  pds.store(forumCollection, mainId, { ...mainRecord, createdBy: { did: password, handle: alice.handle } })
  await assert.rejects(repository.forums.loadForum(mainId), error => !String(error).includes(password))
  await assert.rejects(repository.forums.addForum(differentForum), /Invalid record/)
  pds.store(forumCollection, mainId, mainRecord)
  pds.store(talkCollection, mainId, { ...mainTalkRecord, publicationOrder: 0 })
  await assert.rejects(repository.sessions.addSession({ ...mainTalk, id: secondId }), /Invalid record/)
  for (const invalid of [{ estimatedDurationMinutes: undefined }, { estimatedDurationMinutes: 91 }, { presentationLanguage: undefined }]) {
    pds.store(talkCollection, mainId, { ...mainTalkRecord, ...invalid })
    await assert.rejects(repository.sessions.loadSession(mainId, mainId), /Invalid record/)
  }
  await assert.rejects(repository.forums.addForum({ ...differentForum, createdBy: { ...bob, handle: 'bad handle' } }))
  assert.equal(pds.writes.length, 0)
})

test('limit public results to the fields owned by the forum and talk Lexicons', async t => {
  const pds = givenTransport()
  pds.store(forumCollection, mainId, {
    ...mainRecord, privateDraft: password, createdBy: { ...alice, refreshJwt: password },
  })
  pds.store(talkCollection, mainId, { ...mainTalkRecord, authorization: password, author: { ...bob, token: password } })
  pds.store('app.bsky.feed.post', 'external-id', { text: 'Ignored record' })
  const { repository } = await givenPersistence(t, pds)
  assert.deepEqual(await repository.forumQueries.listForums(), [savedForum])
  assert.deepEqual(await repository.sessionQueries.readSession(mainId, mainId),
    { forum: savedForum, session: { ...mainTalk, slug: 'propose-2' } })
})

test('reject malformed sessions and use the default transport when no fetch is injected', async t => {
  const pds = givenTransport()
  t.mock.method(globalThis, 'fetch', pds.fetch)
  const repository = await openPersistence(t, {})
  assert.deepEqual(await repository.forumQueries.listForums(), [])
  assert.deepEqual(pds.calls.map(call => call.method), ['com.atproto.sync.getLatestCommit', 'com.atproto.sync.getRepo'])

  for (const session of [
    null,
    'unexpected',
    [],
    { did: alice.did, accessJwt: 'access', refreshJwt: 'refresh' },
    { did: repoDid, accessJwt: 7, refreshJwt: 'refresh' },
    { did: repoDid, accessJwt: 'malformed\naccess', refreshJwt: 'refresh' },
    { did: repoDid, accessJwt: 'access', refreshJwt: false },
    { did: repoDid, accessJwt: 'access', refreshJwt: 'malformed\nrefresh' },
  ]) {
    pds.intercept = url => url.pathname.endsWith('.createSession') ? Response.json(session) : undefined
    await assert.rejects(repository.forums.addForum(mainForum), /invalid PDS/i)
  }
})

test('serialize concurrent confirmed writes before exposing their results', async t => {
  const { pds, repository } = await givenPersistence(t)
  const writingFirst = deferredSignal()
  const releaseFirst = deferredSignal()
  pds.intercept = async (url, request) => {
    if (url.pathname.endsWith('.createRecord')) {
      const body = await request.json() as { rkey: string }
      if (body.rkey === mainId) {
        writingFirst.resolve()
        await releaseFirst.promise
      }
    }
  }
  const first = repository.forums.addForum(mainForum)
  const second = repository.forums.addForum(differentForum)
  await writingFirst.promise
  assert.deepEqual(await repository.forumQueries.listForums(), [])
  releaseFirst.resolve()
  assert.ok((await first).ok)
  assert.equal((await repository.forumQueries.findForumBySlug(savedForum.slug))?.id, mainId)
  assert.ok((await second).ok)
  assert.equal((await repository.forumQueries.listForums()).length, 2)
  assert.equal(pds.writes.length, 2)
  assert.equal(pds.calls.filter(call => call.method.endsWith('.getRepo')).length, 1)
})

test('reject invalid record lists and fail promptly if pagination repeats a cursor', async t => {
  const { pds, repository } = await givenPersistence(t)
  for (const page of [
    {},
    { records: [null] },
    { records: [{ uri: 'at://did:plc:other/org.example.openonlineforums.forum/' + mainId, value: mainRecord }] },
    { records: [{ uri: recordUri(forumCollection, 'not-a-uuid'), value: mainRecord }] },
    { records: [], cursor: 2 },
    { records: [], cursor: 'loop' },
  ]) {
    pds.intercept = url => url.pathname.endsWith('.listRecords') ? Response.json(page) : undefined
    await assert.rejects(repository.forums.addForum(mainForum), /record/i)
  }
})

test('validate the target of directly addressed records and forum references', async t => {
  const { pds, repository } = await givenPersistence(t)
  pds.intercept = () => Response.json({ uri: recordUri(forumCollection, secondId), value: mainRecord })
  await assert.rejects(repository.forums.loadForum(mainId), /record URI/i)
  pds.intercept = undefined
  pds.store(talkCollection, mainId, mainTalkRecord)
  assert.equal(await repository.sessionQueries.readSession(mainId, mainId), null)
  assert.equal((await repository.sessions.loadSession(mainId, mainId))?.forumId, mainId)
  pds.store(talkCollection, mainId, { ...mainTalkRecord, forum: recordUri(talkCollection, mainId) })
  await assert.rejects(repository.sessions.loadSession(mainId, mainId), /record URI/i)
})

test('require the latest commit and reconcile when the write receipt is invalid', async t => {
  const { pds, repository } = await givenPersistence(t)
  for (const commit of [{}, { cid: '' }]) {
    pds.intercept = url => url.pathname.endsWith('.getLatestCommit') ? Response.json(commit) : undefined
    await assert.rejects(repository.forums.addForum(mainForum), /commit/i)
  }
  pds.intercept = undefined
  pds.afterWrite = () => Response.json({ uri: recordUri(forumCollection, secondId) })
  assert.deepEqual(await repository.forums.addForum(mainForum), { ok: true, value: savedForum })

  pds.intercept = url => {
    if (url.pathname.endsWith('.createRecord')) return new Response('not JSON', { status: 502 })
    if (url.pathname.endsWith('.getRecord')) return xrpcError('Unavailable', 503)
  }
  await assert.rejects(repository.forums.addForum(differentForum), /createRecord \(502\)/)
})
