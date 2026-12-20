import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readHostedConfig } from '../../../../production/config.ts'
import { createAtprotoPersistence } from '../../../../src/adapters/persistence/atproto/index.ts'
import { startTestPds, type TestPds } from './fixtures/index.ts'

const forumCollection = 'org.example.openonlineforums.forum'
const talkCollection = 'org.example.openonlineforums.talk'
const publishedAt = '2026-12-20T12:00:00.000Z'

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
  const config = await readHostedConfig({
    ORIGIN: 'https://forums.example.org',
    PDS_URL: 'https://pds.example.org',
    PDS_DID: pds.repoDid,
    PDS_APP_PASSWORD: pds.password,
    LEXICON_NAMESPACE: 'org.openonlineforums',
  })
  const options = { ...config.pds, service: pds.service }
  const forumCollection = 'org.openonlineforums.forum'
  const talkCollection = 'org.openonlineforums.talk'
  const { forums, sessions } = await createAtprotoPersistence(options)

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
  assert.deepEqual(await fresh.forums.loadForum(forum.id), forum)
  assert.deepEqual(await fresh.forumQueries.findForumBySlug(forum.slug), forum)
  assert.deepEqual(await fresh.sessionQueries.readSession(forum.id, session.id), { forum, session })
  const defaultNamespace = await createAtprotoPersistence(pds)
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
  assert.equal(await otherWriter.sessions.updateSession(session, changes), null)
  const editedRecord = await readRecord(pds, talkCollection, session.id)
  assert.equal(editedRecord.uri, talkRecord.uri)
  assert.deepEqual(editedRecord.value, { ...talkRecord.value, ...changes })
  assert.deepEqual(await fresh.sessionQueries.readSession(forum.id, session.id), {
    forum, session: { ...session, ...changes },
  })
})

test('concurrent writers keep unique names and slugs and paged reads retain publication order', { timeout: 60_000 }, async context => {
  const pds = await startTestPds()
  context.after(pds.close)
  const { alice, bob } = pds.accounts
  const first = await createAtprotoPersistence(pds)
  const second = await createAtprotoPersistence(pds)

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

  const continued = new Set<string>()
  const pageWithOneRecord: typeof fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input)
    if (url.pathname.endsWith('/com.atproto.repo.listRecords')) {
      url.searchParams.set('limit', '1')
      if (url.searchParams.has('cursor')) continued.add(url.searchParams.get('collection')!)
      return fetch(url, init)
    }
    return fetch(input, init)
  }
  const fresh = await createAtprotoPersistence({ ...pds, fetch: pageWithOneRecord })
  const allForums = await fresh.forumQueries.listForums()
  assert.deepEqual(allForums.map(item => item.slug).sort(), ['field-ecology', 'field-ecology-2', 'field-ecology-3'])
  const talks = await fresh.sessionQueries.listSessions(forum.id)
  assert.deepEqual(talks?.map(item => item.id), [newer.id, older.id])
  assert.deepEqual(continued, new Set([forumCollection, talkCollection]))
})
