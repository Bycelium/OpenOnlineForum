import assert from 'node:assert/strict'
import { DatabaseSync, type SQLOutputValue } from 'node:sqlite'
import { test } from 'node:test'
import { openAppView } from '../../../../src/adapters/persistence/atproto/app_view.ts'
import type { Forum } from '../../../../src/domain/forum.ts'
import type { Talk } from '../../../../src/domain/talk.ts'
import { AppViewUnavailable } from '../../../../src/ports/persistence.ts'
import { forumCollection, repoDid, talkCollection } from './transport.ts'

const account = { did: 'did:plc:researcher', handle: 'researcher.example.org' }
const forum: Forum = { id: 'main', slug: 'eco-science', name: 'Éco Science', createdBy: account }
const otherForum: Forum = {
  id: 'elsewhere', slug: 'astronomy', name: 'Astronomy', createdBy: account, description: 'Look up',
}
const emptyForum: Forum = { id: 'empty', slug: 'botany', name: 'Botany', createdBy: account }
const session: Talk = {
  id: 'first',
  forumId: forum.id,
  slug: 'propose-a-topic',
  title: 'Propose a topic',
  abstract: 'What we can share',
  estimatedDurationMinutes: 15,
  presentationLanguage: 'English',
  format: 'talk',
  author: account,
  publishedAt: '2026-12-20T00:00:00Z',
}
const firstTalk = { session, publicationOrder: 1 }

function summary({ id, slug, title, author, format, publishedAt }: Talk) {
  return { id, slug, title, author, format, publishedAt }
}

test('unavailable views reject reads and a reconciled empty view answers them', async t => {
  const view = openAppView(':memory:', repoDid, forumCollection, talkCollection)
  t.after(() => { view.close(); view.close() })
  assert.equal(view.ready(), false)
  assert.equal(view.head(), null)
  await assert.rejects(view.forumQueries.listForums(), AppViewUnavailable)
  await assert.rejects(view.forumQueries.findForumByName(forum.name), AppViewUnavailable)
  await assert.rejects(view.forumQueries.findForumBySlug(forum.slug), AppViewUnavailable)
  await assert.rejects(view.sessionQueries.listSessions(forum.id), AppViewUnavailable)
  await assert.rejects(view.sessionQueries.readSession(forum.id, session.id), AppViewUnavailable)
  assert.throws(() => view.saveForum(forum, 'a', 'b'), AppViewUnavailable)
  assert.throws(() => view.saveTalk(firstTalk, 'a', 'b'), AppViewUnavailable)

  view.replace({ cid: 'a', forums: [], talks: [] })
  assert.equal(view.ready(), true)
  assert.equal(view.head(), 'a')
  assert.deepEqual(await view.forumQueries.listForums(), [])
  assert.equal(await view.forumQueries.findForumBySlug(forum.slug), null)
  assert.equal(await view.sessionQueries.listSessions(forum.id), null)
  assert.equal(await view.sessionQueries.readSession(forum.id, session.id), null)
})

test('projects public records with existing name equality and publication ordering', async t => {
  const view = openAppView(':memory:', repoDid, forumCollection, talkCollection)
  t.after(view.close)

  const sameDate = { ...session, id: 'second', slug: 'second', publishedAt: '2026-12-19T19:00:00-05:00' }
  const olderDate = { ...session, id: 'third', slug: 'third', publishedAt: '2026-12-18T00:00:00Z' }
  const differentForum = { ...session, id: 'unrelated', forumId: otherForum.id }

  view.replace({
    cid: 'a',
    forums: [forum, otherForum, emptyForum],
    talks: [
      firstTalk,
      { session: differentForum, publicationOrder: 1 },
      { session: sameDate, publicationOrder: 2 },
      { session: olderDate, publicationOrder: 3 },
    ],
  })
  assert.deepEqual(await view.forumQueries.listForums(), [otherForum, emptyForum, forum])
  assert.deepEqual(await view.forumQueries.findForumByName(' E\u0301co  science '), forum)
  assert.equal(await view.forumQueries.findForumByName('Eco Science'), null)
  assert.equal(await view.forumQueries.findForumByName('Éco-Science'), null)
  assert.deepEqual(await view.forumQueries.findForumBySlug(forum.slug), forum)
  assert.deepEqual(await view.sessionQueries.listSessions(emptyForum.id), [])
  assert.deepEqual(await view.sessionQueries.listSessions(forum.id),
    [summary(sameDate), summary(session), summary(olderDate)])
  assert.deepEqual(await view.sessionQueries.readSession(forum.id, session.id), { forum, session })
  assert.equal(await view.sessionQueries.readSession(otherForum.id, session.id), null)
})

test('applies individual writes and tracks only confirmed consecutive repository commits', async t => {
  const view = openAppView(':memory:', repoDid, forumCollection, talkCollection)
  t.after(view.close)
  view.replace({ cid: 'a', forums: [forum], talks: [firstTalk] })
  view.saveForum(otherForum, 'a', 'b')
  assert.equal(view.head(), 'b')
  assert.deepEqual(await view.forumQueries.listForums(), [otherForum, forum])

  const edited = { ...session, title: 'A revised title', editedAt: '2026-12-21T00:00:00Z' }
  view.saveTalk({ session: edited, publicationOrder: 1 }, 'b', 'c')
  assert.equal(view.head(), 'c')
  assert.deepEqual(await view.sessionQueries.readSession(forum.id, session.id), { forum, session: edited })
  assert.deepEqual(await view.sessionQueries.listSessions(forum.id), [summary(edited)])

  view.saveForum(emptyForum, 'unseen', 'd')
  assert.equal(view.head(), null)
  assert.deepEqual(await view.forumQueries.findForumBySlug(emptyForum.slug), emptyForum)
  assert.equal(view.ready(), true)

  view.replace({ cid: 'e', forums: [forum], talks: [] })
  view.saveTalk(firstTalk, 'e', undefined)
  assert.equal(view.head(), null)
  assert.deepEqual(await view.sessionQueries.listSessions(forum.id), [summary(session)])
  assert.equal(await view.forumQueries.findForumBySlug(otherForum.slug), null)

  const orphan = { ...session, id: 'orphan', forumId: 'missing' }
  assert.throws(() => view.saveTalk({ session: orphan, publicationOrder: 1 }, 'e', 'f'), /FOREIGN KEY/)
  assert.deepEqual(await view.sessionQueries.listSessions(forum.id), [summary(session)])
})

test('uses SQLite indexes to read one forum and talk with 10,000 unrelated talks', async t => {
  const prepared: string[] = []
  let database: DatabaseSync | undefined
  const prepare = DatabaseSync.prototype.prepare
  const capture = t.mock.method(DatabaseSync.prototype, 'prepare', function (this: DatabaseSync, sql: string) {
    database = this
    prepared.push(sql)
    return prepare.call(this, sql)
  })
  const view = openAppView(':memory:', repoDid, forumCollection, talkCollection)
  t.after(view.close)
  capture.mock.restore()

  view.replace({
    cid: 'a',
    forums: [otherForum, forum],
    talks: [
      firstTalk,
      ...Array.from({ length: 10_000 }, (_, index) => ({
        session: { ...session, forumId: otherForum.id, id: `other-${index}`, slug: `other-${index}` },
        publicationOrder: index + 1,
      })),
    ],
  })
  assert.deepEqual(await view.forumQueries.listForums(), [otherForum, forum])
  assert.deepEqual(await view.forumQueries.findForumByName(' astronomy '), otherForum)
  assert.deepEqual(await view.sessionQueries.listSessions(forum.id), [summary(session)])
  assert.deepEqual(await view.sessionQueries.readSession(forum.id, session.id), { forum, session })

  // Explain the prepared production statements against the schema created by the adapter.
  const selection = prepared.find(statement => /WHERE forumId = \? ORDER BY/.test(statement))
  const detail = prepared.find(statement => /WHERE id = \? AND forumId = \?/.test(statement))
  const slug = prepared.find(statement => /WHERE slug = \?/.test(statement))
  assert.ok(database && selection && detail && slug)
  assert.ok(prepared.includes('SELECT id, name FROM app_view_v1_forums'))
  assert.doesNotMatch(selection, /abstract|estimatedDurationMinutes|presentationLanguage|editedAt/)
  for (const [statement, match, parameters] of [
    [selection, /SEARCH .*USING COVERING INDEX app_view_v1_talk_order \(forumId=\?\)/, [forum.id]],
    [detail, /SEARCH .*USING INDEX .*\(id=\?\)/, [session.id, forum.id]],
    [slug, /SEARCH .*USING INDEX .*\(slug=\?\)/, [forum.slug]],
  ] as const) {
    const plan: Record<string, SQLOutputValue>[] =
      database.prepare(`EXPLAIN QUERY PLAN ${statement}`).all(...parameters)
    assert.match(String(plan[0].detail), match)
    assert.equal(plan.length, 1)
  }
})

test('closes SQLite when creating the projection schema fails', t => {
  let database: DatabaseSync | undefined
  t.mock.method(DatabaseSync.prototype, 'exec', function (this: DatabaseSync) {
    database = this
    throw new Error('Schema initialization failed.')
  })
  assert.throws(() => openAppView(':memory:', repoDid, forumCollection, talkCollection), /Schema initialization failed/)
  assert.equal(database?.isOpen, false)
})
