import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { readHostedConfig } from '../../../../production/config.ts'
import { createAtprotoPersistence } from '../../../../src/adapters/persistence/atproto/index.ts'
import { AppViewUnavailable } from '../../../../src/ports/persistence.ts'
import { hostedMailTestEnvironment } from '../../../support/hosted_mail.ts'
import { participantClients, startTestPds, type TestPds } from './fixtures/index.ts'

const forumCollection = 'org.example.openonlineforums.forum'
const talkCollection = 'org.example.openonlineforums.talk'
const publishedAt = '2026-12-20T12:00:00.000Z'

test('first snapshot becomes available after a temporary PDS outage', { timeout: 60_000 }, async context => {
  const pds = await startTestPds()
  context.after(pds.close)
  let offline = true
  const view = await createAtprotoPersistence({
    ...pds,
    fetch: (input, init) => offline ? Promise.reject(new Error('PDS unavailable')) : fetch(input, init),
  })
  context.after(() => view.close())
  await assert.rejects(view.forumQueries.listForums(), AppViewUnavailable)
  offline = false
  const deadline = Date.now() + 20_000
  while (true) {
    try {
      assert.deepEqual(await view.forumQueries.listForums(), [])
      break
    } catch (error) {
      if (!(error instanceof AppViewUnavailable) || Date.now() >= deadline) throw error
      await new Promise(resolve => setTimeout(resolve, 100))
    }
  }
})

test('public queries use a durable snapshot and recover external changes after restart', { timeout: 60_000 }, async context => {
  const pds = await startTestPds()
  context.after(pds.close)
  const directory = await mkdtemp(join(tmpdir(), 'forum-appview-integration-'))
  context.after(() => rm(directory, { recursive: true, force: true }))
  const appViewPath = join(directory, 'appview.sqlite')
  const calls: string[] = []
  let offline = false
  const observedFetch: typeof fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input)
    calls.push(url.pathname)
    if (offline) return Promise.reject(new Error('PDS unavailable'))
    return fetch(input, init)
  }
  let view = await createAtprotoPersistence({ ...pds, appViewPath, fetch: observedFetch })
  context.after(() => view.close())
  assert.ok(calls.some(path => path.endsWith('/com.atproto.sync.getRepo')))
  const result = await view.forums.addForum({ id: crypto.randomUUID(), name: 'Replication', createdBy: pds.accounts.alice })
  assert.ok(result.ok)
  const forum = result.value
  const session = await view.sessions.addSession({
    id: crypto.randomUUID(), forumId: forum.id, title: 'Credit', abstract: 'Credit replication.',
    estimatedDurationMinutes: 15, presentationLanguage: 'English', format: 'talk',
    author: pds.accounts.alice, publishedAt,
  })
  calls.length = 0
  assert.deepEqual(await view.forumQueries.listForums(), [forum])
  assert.deepEqual(await view.forumQueries.findForumBySlug(forum.slug), forum)
  assert.deepEqual(await view.forumQueries.findForumByName(forum.name), forum)
  assert.deepEqual((await view.sessionQueries.listSessions(forum.id))?.map(item => item.id), [session.id])
  assert.deepEqual(await view.sessionQueries.readSession(forum.id, session.id), { forum, session })
  assert.deepEqual(calls, [])
  const firstEdit = { title: 'Credit for replication', abstract: session.abstract, estimatedDurationMinutes: 15,
    presentationLanguage: 'English', editedAt: '2026-12-20T13:00:00.000Z' }
  const edited = await view.sessions.updateSession(session, firstEdit)
  assert.deepEqual(edited, { ...session, ...firstEdit })
  calls.length = 0
  assert.deepEqual(await view.sessionQueries.readSession(forum.id, session.id), { forum, session: edited })
  assert.deepEqual(calls, [])
  view.close()

  offline = true
  view = await createAtprotoPersistence({ ...pds, appViewPath, fetch: observedFetch })
  assert.deepEqual(await view.sessionQueries.readSession(forum.id, session.id), { forum, session: edited })
  view.close()

  const writer = await createAtprotoPersistence(pds)
  const changes = { title: 'Shared credit', abstract: session.abstract, estimatedDurationMinutes: 15,
    presentationLanguage: 'English', editedAt: '2026-12-21T12:00:00.000Z' }
  assert.ok(edited)
  assert.deepEqual(await writer.sessions.updateSession(edited, changes), { ...edited, ...changes })
  writer.close()
  offline = false
  view = await createAtprotoPersistence({ ...pds, appViewPath, fetch: observedFetch })
  const deadline = Date.now() + 10_000
  while ((await view.sessionQueries.readSession(forum.id, session.id))?.session.title !== changes.title && Date.now() < deadline) {
    await new Promise(resolve => setTimeout(resolve, 50))
  }
  assert.deepEqual(await view.sessionQueries.readSession(forum.id, session.id), { forum, session: { ...session, ...changes } })
})

async function readRecord(pds: TestPds, collection: string, rkey: string) {
  const url = new URL('/xrpc/com.atproto.repo.getRecord', pds.service)
  url.search = new URLSearchParams({ repo: pds.repoDid, collection, rkey }).toString()
  const response = await fetch(url)
  assert.equal(response.status, 200)
  return await response.json()
}

test('hosted configuration writes and reopens public records in its own Lexicon namespace', { timeout: 60_000 }, async context => {
  const pds = await startTestPds()
  context.after(pds.close)
  const { alice, bob } = pds.accounts
  const config = readHostedConfig({
    ...hostedMailTestEnvironment(tmpdir()),
    ORIGIN: 'https://forums.example.org',
    PDS_URL: 'https://pds.example.org',
    PDS_DID: pds.repoDid,
    PDS_APP_PASSWORD: pds.password,
    LEXICON_NAMESPACE: 'org.openonlineforums',
  })
  const options = { ...config.pds, service: pds.service }
  const forumCollection = 'org.openonlineforums.forum'
  const talkCollection = 'org.openonlineforums.talk'
  const persistence = await createAtprotoPersistence(options)
  context.after(() => persistence.close())
  const { forums, sessions } = persistence

  const created = await forums.addForum({
    id: crypto.randomUUID(),
    name: 'Replication',
    description: 'Give replication teams credit',
    createdBy: alice,
  })
  assert.ok(created.ok)
  const forum = created.value
  const session = await sessions.addSession({
    id: crypto.randomUUID(),
    forumId: forum.id,
    title: 'Who gets credit for replication?',
    abstract: 'Consider a shared standard for credit.',
    estimatedDurationMinutes: 15,
    presentationLanguage: 'English',
    format: 'talk',
    author: bob,
    publishedAt,
  })

  const forumRecord = await readRecord(pds, forumCollection, forum.id)
  const talkRecord = await readRecord(pds, talkCollection, session.id)
  assert.equal(forumRecord.uri, `at://${pds.repoDid}/${forumCollection}/${forum.id}`)
  assert.deepEqual(forumRecord.value, {
    $type: forumCollection,
    slug: forum.slug,
    name: forum.name,
    description: forum.description,
    createdBy: alice,
  })
  assert.equal(talkRecord.uri, `at://${pds.repoDid}/${talkCollection}/${session.id}`)
  assert.deepEqual(talkRecord.value, {
    $type: talkCollection,
    slug: session.slug,
    forum: forumRecord.uri,
    title: session.title,
    abstract: session.abstract,
    estimatedDurationMinutes: 15,
    presentationLanguage: 'English',
    author: bob,
    publishedAt,
    publicationOrder: 1,
  })

  const fresh = await createAtprotoPersistence(options)
  context.after(() => fresh.close())
  assert.deepEqual(await fresh.forums.loadForum(forum.id), forum)
  assert.deepEqual(await fresh.forumQueries.findForumBySlug(forum.slug), forum)
  assert.deepEqual(await fresh.sessionQueries.readSession(forum.id, session.id), { forum, session })
  const defaultNamespace = await createAtprotoPersistence(pds)
  context.after(() => defaultNamespace.close())
  assert.deepEqual(await defaultNamespace.forumQueries.listForums(), [])

  const changes = {
    title: 'How should journals credit replication?',
    abstract: 'Compare practices across journals.',
    estimatedDurationMinutes: 18,
    presentationLanguage: 'English and French',
    editedAt: '2026-12-21T12:00:00.000Z',
  }
  const otherWriter = await createAtprotoPersistence({
    ...options,
    fetch: async (input, init) => {
      const url = new URL(input instanceof Request ? input.url : input)
      if (url.pathname.endsWith('.applyWrites')) {
        assert.deepEqual(await sessions.updateSession(session, changes), { ...session, ...changes })
      }
      return fetch(input, init)
    },
  })
  context.after(() => otherWriter.close())
  assert.equal(await otherWriter.sessions.updateSession(session, changes), null)
  const editedRecord = await readRecord(pds, talkCollection, session.id)
  assert.equal(editedRecord.uri, talkRecord.uri)
  assert.deepEqual(editedRecord.value, { ...talkRecord.value, ...changes })
  const afterEdit = await createAtprotoPersistence(options)
  context.after(() => afterEdit.close())
  assert.deepEqual(await afterEdit.sessionQueries.readSession(forum.id, session.id), {
    forum, session: { ...session, ...changes },
  })
})

test('concurrent writers keep unique names and slugs and snapshots retain publication order', { timeout: 60_000 }, async context => {
  const pds = await startTestPds()
  context.after(pds.close)
  const { alice, bob } = pds.accounts
  const first = await createAtprotoPersistence(pds)
  const second = await createAtprotoPersistence(pds)
  context.after(() => { first.close(); second.close() })

  const matching = await Promise.all([
    first.forums.addForum({ id: crypto.randomUUID(), name: 'Field Ecology', createdBy: alice }),
    second.forums.addForum({ id: crypto.randomUUID(), name: 'field   ecology', createdBy: bob }),
  ])
  const created = matching.find(result => result.ok)
  const duplicate = matching.find(result => !result.ok)
  assert.ok(created && duplicate)
  const forum = created.value
  assert.deepEqual(duplicate.forum, forum)
  assert.equal(forum.slug, 'field-ecology')

  const similarForums = await Promise.all([
    first.forums.addForum({ id: crypto.randomUUID(), name: 'Field-Ecology', createdBy: alice }),
    second.forums.addForum({ id: crypto.randomUUID(), name: 'Field: Ecology', createdBy: bob }),
  ])
  assert.deepEqual(similarForums.flatMap(result => result.ok ? [result.value.slug] : []).sort(),
    ['field-ecology-2', 'field-ecology-3'])

  const talk = {
    forumId: forum.id,
    title: 'Shared methods',
    abstract: 'Compare field measurements.',
    estimatedDurationMinutes: 25,
    presentationLanguage: 'English',
    format: 'talk' as const,
    publishedAt,
  }
  const submitted = await Promise.all([
    first.sessions.addSession({ ...talk, id: crypto.randomUUID(), author: alice }),
    second.sessions.addSession({ ...talk, id: crypto.randomUUID(), author: bob }),
  ])
  const older = submitted.find(session => session.slug === 'shared-methods')
  const newer = submitted.find(session => session.slug === 'shared-methods-2')
  assert.ok(older && newer)
  assert.equal((await readRecord(pds, talkCollection, older.id)).value.publicationOrder, 1)
  assert.equal((await readRecord(pds, talkCollection, newer.id)).value.publicationOrder, 2)

  const methods: string[] = []
  const observeSnapshot: typeof fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input)
    methods.push(url.pathname)
    return fetch(input, init)
  }
  const fresh = await createAtprotoPersistence({ ...pds, fetch: observeSnapshot })
  context.after(() => fresh.close())
  assert.ok(methods.some(method => method.endsWith('/com.atproto.sync.getRepo')))
  assert.ok(!methods.some(method => method.endsWith('/com.atproto.repo.listRecords')))
  const allForums = await fresh.forumQueries.listForums()
  assert.deepEqual(allForums.map(item => item.slug).sort(), ['field-ecology', 'field-ecology-2', 'field-ecology-3'])
  const talks = await fresh.sessionQueries.listSessions(forum.id)
  assert.deepEqual(talks?.map(item => item.id), [newer.id, older.id])
})

test('both local participants own public bookmarks and a fresh view discovers them without a browser session',
  { timeout: 60_000 }, async context => {
    const pds = await startTestPds()
    context.after(pds.close)
    const { alice, bob, founder } = pds.accounts
    assert.deepEqual(Object.keys(pds.participantPasswords).sort(), [alice.did, bob.did].sort())
    const collection = 'org.example.openonlineforums.bookmark'
    const open = async () => {
      const view = await createAtprotoPersistence({ ...pds, participantClients: participantClients(pds) })
      context.after(() => view.close())
      return view
    }
    const view = await open()
    const result = await view.forums.addForum({ id: crypto.randomUUID(), name: 'Planning', createdBy: founder })
    assert.ok(result.ok)
    const forumId = result.value.id
    const talk = await view.sessions.addSession({
      id: crypto.randomUUID(), forumId, title: 'Methods', abstract: 'Compare field methods.',
      estimatedDurationMinutes: 10, presentationLanguage: 'English', format: 'talk', author: founder, publishedAt,
    })

    for (const { did } of [bob, alice]) {
      await view.bookmarks.setInterest(did, talk.id, true)
      if (did === bob.did) {
        for (const repo of [alice.did, pds.repoDid]) {
          const url = new URL('/xrpc/com.atproto.repo.listRecords', pds.service)
          url.search = new URLSearchParams({ repo, collection }).toString()
          const response = await fetch(url)
          assert.equal(response.status, 200)
          assert.deepEqual((await response.json()).records, [])
        }
      }
      const saved = await readRecord({ ...pds, repoDid: did }, collection, talk.id)
      assert.equal(saved.uri, `at://${did}/${collection}/${talk.id}`)
      assert.deepEqual(saved.value, {
        $type: collection, session: `at://${pds.repoDid}/org.example.openonlineforums.talk/${talk.id}`,
      })
    }
    view.close()
    const fresh = await open()
    assert.deepEqual(await fresh.interestQueries.listInterests(forumId, bob.did),
      [{ sessionId: talk.id, count: 3, interested: true }])
    await fresh.bookmarks.setInterest(bob.did, talk.id, false)
    fresh.close()
    const afterDelete = await open()
    assert.deepEqual(await afterDelete.interestQueries.listInterests(forumId, bob.did),
      [{ sessionId: talk.id, count: 2, interested: false }])
  })
