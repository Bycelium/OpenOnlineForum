import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test, type TestContext } from 'node:test'
import { openAppView } from '../../../../src/adapters/persistence/atproto/app_view.ts'
import type { Forum } from '../../../../src/domain/forum.ts'
import type { Talk } from '../../../../src/domain/talk.ts'
import { AppViewUnavailable } from '../../../../src/ports/persistence.ts'
import { forumCollection, repoDid, talkCollection } from './transport.ts'

const creator = { did: 'did:plc:researcher', handle: 'researcher.example.org' }
const forum: Forum = { id: 'main', slug: 'open-science', name: 'Open Science', createdBy: creator }
const session: Talk = {
  id: 'first',
  forumId: forum.id,
  slug: 'shared-methods',
  title: 'Shared methods',
  abstract: 'How to compare experiments.',
  estimatedDurationMinutes: 15,
  presentationLanguage: 'English',
  format: 'talk',
  author: creator,
  publishedAt: '2026-12-20T00:00:00Z',
}
const talk = { session, publicationOrder: 1 }

async function givenDatabase(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), 'open-online-forums-appview-'))
  const path = join(directory, 'view.sqlite')
  const handles: ReturnType<typeof openAppView>[] = []
  t.after(async () => {
    for (const view of handles) view.close()
    await rm(directory, { recursive: true, force: true })
  })
  return {
    path,
    open(did = repoDid, forums = forumCollection, talks = talkCollection) {
      const view = openAppView(path, did, forums, talks)
      handles.push(view)
      return view
    },
  }
}

test('failed durable replacement leaves the previous complete projection and checkpoint', async t => {
  const { open } = await givenDatabase(t)
  const initial = open()
  initial.replace({ cid: 'initial', forums: [forum], talks: [talk] })
  initial.close()

  const reopened = open()
  const revisedForum = { ...forum, id: 'revised' }
  assert.throws(() => reopened.replace({ cid: 'faulty', forums: [revisedForum], talks: [talk] }), /FOREIGN KEY/)
  reopened.close()

  const available = open()
  assert.equal(available.ready(), true)
  assert.equal(available.head(), 'initial')
  assert.deepEqual(await available.forumQueries.findForumBySlug(forum.slug), forum)
  assert.deepEqual(await available.sessionQueries.readSession(forum.id, session.id), { forum, session })

  available.replace({ cid: 'repaired', forums: [revisedForum], talks: [] })
  available.close()

  const repaired = open()
  assert.equal(repaired.head(), 'repaired')
  assert.deepEqual(await repaired.forumQueries.listForums(), [revisedForum])
  assert.equal(await repaired.sessionQueries.readSession(forum.id, session.id), null)
})

test('foreign and incompatible stored snapshots remain unavailable until rebuilt', async t => {
  const { open, path } = await givenDatabase(t)
  const initial = open()
  initial.replace({ cid: 'initial', forums: [forum], talks: [talk] })
  initial.close()

  for (const identity of [
    ['did:plc:someone-else', forumCollection, talkCollection],
    [repoDid, 'org.example.other.forum', talkCollection],
    [repoDid, forumCollection, 'org.example.other.talk'],
  ] as const) {
    const foreign = open(...identity)
    assert.equal(foreign.ready(), false)
    assert.equal(foreign.head(), null)
    await assert.rejects(foreign.forumQueries.listForums(), AppViewUnavailable)
    foreign.close()
  }

  {
    using database = new DatabaseSync(path)
    database.exec('UPDATE app_view_v1_snapshot SET version = 2')
  }
  const incompatible = open()
  assert.equal(incompatible.ready(), false)
  assert.equal(incompatible.head(), null)
  await assert.rejects(incompatible.sessionQueries.readSession(forum.id, session.id), AppViewUnavailable)

  incompatible.replace({ cid: 'compatible', forums: [], talks: [] })
  incompatible.close()

  const compatible = open()
  assert.equal(compatible.ready(), true)
  assert.equal(compatible.head(), 'compatible')
  assert.deepEqual(await compatible.forumQueries.listForums(), [])
})
