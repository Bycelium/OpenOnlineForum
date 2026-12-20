import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createAtprotoPersistence } from '../../../../src/adapters/persistence/atproto/index.ts'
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

async function givenPersistence() {
  const pds = givenTransport()
  const repository = await createAtprotoPersistence({ service, repoDid, password, fetch: pds.fetch })
  return { pds, repository }
}

async function givenPublishedTalk() {
  const { pds, repository } = await givenPersistence()
  pds.store(forumCollection, mainId, mainRecord)
  pds.store(talkCollection, mainId, mainTalkRecord)
  return { pds, repository, session: { ...mainTalk, slug: mainTalkRecord.slug } }
}

test('each adapter uses its own collection names and validates custom Lexicon records', async () => {
  const { pds, repository } = await givenPersistence()
  const lexiconNamespace = 'org.openonlineforums'
  const hosted = await createAtprotoPersistence({ service, repoDid, password, fetch: pds.fetch, lexiconNamespace })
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
  await assert.rejects(hosted.sessionQueries.readSession(mainId, mainId), /Invalid record/)
})

function deferredSignal() {
  let resolve!: () => void
  const promise = new Promise<void>(done => { resolve = done })
  return { promise, resolve }
}

test('write permanent forums and open them from a fresh adapter over multiple public pages', async () => {
  const { pds, repository } = await givenPersistence()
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

  const fresh = await createAtprotoPersistence({ service: service.href, repoDid, password, fetch: pds.fetch })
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

test('persist talk attribution, forum URI and tie order, and expose session details and summaries', async () => {
  const { pds, repository } = await givenPersistence()
  pds.store(forumCollection, mainId, mainRecord)
  pds.store(forumCollection, secondId, { ...mainRecord, slug: 'second-forum', name: 'Second Forum' })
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

  const fresh = await createAtprotoPersistence({ service, repoDid, password, fetch: pds.fetch })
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

test('edit a talk at the same record key and keep its publication metadata', async () => {
  const { pds, repository, session } = await givenPublishedTalk()
  assert.deepEqual(await repository.sessions.loadSession(mainId, mainId), session)
  assert.equal(await repository.sessions.loadSession(secondId, mainId), null)
  assert.equal(await repository.sessions.loadSession(mainId, missingId), null)
  await repository.sessions.addSession({ ...mainTalk, id: secondId })

  assert.deepEqual(await repository.sessions.updateSession(session, correction), { ...session, ...correction })
  const { collection, rkey, record } = pds.writes[1]
  assert.deepEqual({ collection, rkey, record }, {
    collection: talkCollection, rkey: mainId, record: { ...mainTalkRecord, ...correction },
  })
  const fresh = await createAtprotoPersistence({ service, repoDid, password, fetch: pds.fetch })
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

test('retry unrelated commits and reject stale edits, including those that produce the same content', async () => {
  const { pds, repository, session } = await givenPublishedTalk()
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

test('reconcile an uncertain edit from the record in the PDS', async () => {
  const { pds, repository, session } = await givenPublishedTalk()
  pds.expireAccess = true
  pds.intercept = url => url.pathname.endsWith('.applyWrites') ? xrpcError('Unavailable', 503) : undefined
  await assert.rejects(repository.sessions.updateSession(session, correction), /applyWrites \(503\)/)
  assert.deepEqual(await repository.sessions.loadSession(mainId, mainId), session)

  pds.intercept = undefined
  pds.afterWrite = () => xrpcError('Unavailable', 503)
  assert.deepEqual(await repository.sessions.updateSession(session, correction), { ...session, ...correction })
  assert.equal(pds.calls.filter(call => call.method.endsWith('.refreshSession')).length, 1)
})

test('recheck names and slugs after a concurrent commit and keep the same record key', async () => {
  const { pds, repository } = await givenPersistence()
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

test('bound write retries when the repository keeps changing', async () => {
  const { pds, repository } = await givenPersistence()
  pds.beforeWrite = () => pds.store(talkCollection, secondId, mainTalkRecord)
  await assert.rejects(repository.forums.addForum(mainForum), /kept changing/)
  assert.ok(pds.writes.length > 1 && pds.writes.length <= 10)
  assert.equal(await repository.forums.loadForum(mainId), null)
})

test('recover an uncertain create by looking up the attempted record by ID', async () => {
  const { pds, repository } = await givenPersistence()
  pds.afterWrite = () => { throw new Error('Connection closed after storing the record') }
  assert.deepEqual(await repository.forums.addForum(mainForum), { ok: true, value: savedForum })
  pds.afterWrite = () => new Response(null, { status: 503 })
  assert.deepEqual(await repository.sessions.addSession(mainTalk), { ...mainTalk, slug: 'propose-2' })
  assert.equal(pds.writes.length, 2)
})

test('reject an uncertain create when the record is absent or has different data', async () => {
  const { pds, repository } = await givenPersistence()
  pds.intercept = url => url.pathname.endsWith('.createRecord') ? xrpcError(password, 503) : undefined
  await assert.rejects(repository.forums.addForum(mainForum), error => !String(error).includes(password))
  pds.intercept = undefined
  pds.afterWrite = record => {
    record.value = { ...record.value, name: 'Unrelated data at the same key' }
    return new Response(null, { status: 503 })
  }
  await assert.rejects(repository.forums.addForum(mainForum))
})

test('refresh expired write credentials and keep them out of public requests', async () => {
  const { pds, repository } = await givenPersistence()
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

test('report PDS errors other than RecordNotFound and reject malformed records', async () => {
  const { pds, repository } = await givenPersistence()
  pds.intercept = url => url.pathname.endsWith('.getRecord') ? xrpcError('RepoNotFound', 404) : undefined
  await assert.rejects(repository.forums.loadForum(mainId))
  pds.intercept = undefined
  pds.store(forumCollection, mainId, { ...mainRecord, createdBy: { did: password, handle: alice.handle } })
  await assert.rejects(repository.forums.loadForum(mainId), error => !String(error).includes(password))
  await assert.rejects(repository.forumQueries.listForums())
  pds.store(forumCollection, mainId, mainRecord)
  pds.store(talkCollection, mainId, { ...mainTalkRecord, publicationOrder: 0 })
  await assert.rejects(repository.sessionQueries.listSessions(mainId))
  for (const invalid of [{ estimatedDurationMinutes: undefined }, { estimatedDurationMinutes: 91 }, { presentationLanguage: undefined }]) {
    pds.store(talkCollection, mainId, { ...mainTalkRecord, ...invalid })
    await assert.rejects(repository.sessionQueries.readSession(mainId, mainId), /Invalid record/)
  }
  await assert.rejects(repository.forums.addForum({ ...differentForum, createdBy: { ...bob, handle: 'bad handle' } }))
  assert.equal(pds.writes.length, 0)
})

test('limit public results to the fields owned by the forum and talk Lexicons', async () => {
  const { pds, repository } = await givenPersistence()
  pds.store(forumCollection, mainId, {
    ...mainRecord, privateDraft: password, createdBy: { ...alice, refreshJwt: password },
  })
  pds.store(talkCollection, mainId, { ...mainTalkRecord, authorization: password, author: { ...bob, token: password } })
  assert.deepEqual(await repository.forumQueries.listForums(), [savedForum])
  assert.deepEqual(await repository.sessionQueries.readSession(mainId, mainId),
    { forum: savedForum, session: { ...mainTalk, slug: 'propose-2' } })
})

test('reject malformed sessions and use the default transport when no fetch is injected', async t => {
  const pds = givenTransport()
  t.mock.method(globalThis, 'fetch', pds.fetch)
  const repository = await createAtprotoPersistence({ service, repoDid, password })
  assert.deepEqual(await repository.forumQueries.listForums(), [])
  assert.deepEqual(pds.calls.map(call => call.method), ['com.atproto.repo.listRecords'])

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

test('concurrent writes share one session refresh and a late expiry reuses the new session', async () => {
  const { pds, repository } = await givenPersistence()
  const attempted = deferredSignal()
  const refreshStarted = deferredSignal()
  const refreshCanFinish = deferredSignal()
  const lateExpiry = deferredSignal()
  let expiredWrites = 0
  pds.intercept = async (url, request) => {
    if (url.pathname.endsWith('.refreshSession')) {
      refreshStarted.resolve()
      await refreshCanFinish.promise
    }
    if (url.pathname.endsWith('.createRecord') && request.headers.get('authorization') === 'Bearer access-1') {
      expiredWrites++
      if (expiredWrites === 3) {
        attempted.resolve()
        await lateExpiry.promise
      }
      return xrpcError('ExpiredToken', 401)
    }
  }

  const first = repository.forums.addForum(mainForum)
  const second = repository.forums.addForum(differentForum)
  const third = repository.forums.addForum({ ...mainForum, id: thirdId, name: 'Another Forum' })
  await Promise.all([attempted.promise, refreshStarted.promise])
  refreshCanFinish.resolve()
  await Promise.race([first, second, third])
  lateExpiry.resolve()
  assert.ok((await Promise.all([first, second, third])).every(result => result.ok))
  assert.equal(pds.calls.filter(call => call.method.endsWith('.createSession')).length, 1)
  assert.equal(pds.calls.filter(call => call.method.endsWith('.refreshSession')).length, 1)
})

test('reject invalid record lists and fail promptly if pagination repeats a cursor', async () => {
  const { pds, repository } = await givenPersistence()
  for (const page of [
    {},
    { records: [null] },
    { records: [{ uri: 'at://did:plc:other/org.example.openonlineforums.forum/' + mainId, value: mainRecord }] },
    { records: [{ uri: recordUri(forumCollection, 'not-a-uuid'), value: mainRecord }] },
    { records: [], cursor: 2 },
    { records: [], cursor: 'loop' },
  ]) {
    pds.intercept = () => Response.json(page)
    await assert.rejects(repository.forumQueries.listForums(), /record/i)
  }
})

test('validate the target of directly addressed records and forum references', async () => {
  const { pds, repository } = await givenPersistence()
  pds.intercept = () => Response.json({ uri: recordUri(forumCollection, secondId), value: mainRecord })
  await assert.rejects(repository.forums.loadForum(mainId), /record URI/i)
  pds.intercept = undefined
  pds.store(talkCollection, mainId, mainTalkRecord)
  assert.equal(await repository.sessionQueries.readSession(mainId, mainId), null)
  pds.store(talkCollection, mainId, { ...mainTalkRecord, forum: recordUri(talkCollection, mainId) })
  await assert.rejects(repository.sessionQueries.readSession(mainId, mainId), /record URI/i)
})

test('require the latest commit and reconcile when the write receipt is invalid', async () => {
  const { pds, repository } = await givenPersistence()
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
