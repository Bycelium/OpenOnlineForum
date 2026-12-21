import { DatabaseSync } from 'node:sqlite'
import type { Forum } from '../../../domain/forum.ts'
import { forumNamesMatch } from '../../../domain/forum_name.ts'
import type { Talk } from '../../../domain/talk.ts'
import { AppViewUnavailable } from '../../../ports/persistence.ts'
import type { ForumQueries, ForumView } from '../../../ports/queries/forum_queries.ts'
import type { SessionDetails, SessionQueries, SessionSummary } from '../../../ports/queries/session_queries.ts'

const projectionVersion = 1
type IndexedTalk = { session: Talk; publicationOrder: number }
type Snapshot = { cid: string; forums: Forum[]; talks: IndexedTalk[] }

type ForumRow = {
  id: string
  slug: string
  name: string
  description: string | null
  creatorDid: string
  creatorHandle: string
}

type SummaryRow = {
  id: string
  slug: string
  title: string
  authorDid: string
  authorHandle: string
  publishedAt: string
}

type TalkRow = SummaryRow & {
  forumId: string
  abstract: string
  estimatedDurationMinutes: number
  presentationLanguage: string
  editedAt: string | null
}

const forumColumns = 'id, slug, name, description, creatorDid, creatorHandle'
const summaryColumns = 'id, slug, title, authorDid, authorHandle, publishedAt'
const detailColumns = 'forumId, abstract, estimatedDurationMinutes, presentationLanguage, editedAt'
const talkColumns = `${summaryColumns}, ${detailColumns}, publishedTimestamp, publicationOrder`

function readForum({ id, slug, name, description, creatorDid, creatorHandle }: ForumRow): ForumView {
  return {
    id, slug, name, createdBy: { did: creatorDid, handle: creatorHandle },
    ...(description === null ? {} : { description }),
  }
}

function readSummary({ id, slug, title, authorDid, authorHandle, publishedAt }: SummaryRow): SessionSummary {
  return { id, slug, title, format: 'talk', author: { did: authorDid, handle: authorHandle }, publishedAt }
}

function readTalk(row: TalkRow): SessionDetails {
  const { forumId, abstract, estimatedDurationMinutes, presentationLanguage, editedAt } = row
  return {
    ...readSummary(row), forumId, abstract, estimatedDurationMinutes, presentationLanguage,
    ...(editedAt === null ? {} : { editedAt }),
  }
}

function forumValues({ id, slug, name, description, createdBy }: Forum) {
  return [id, slug, name, description ?? null, createdBy.did, createdBy.handle]
}

function talkValues({ session, publicationOrder }: IndexedTalk) {
  const {
    id, slug, title, author, publishedAt, forumId, abstract, estimatedDurationMinutes, presentationLanguage, editedAt,
  } = session
  return [
    id, slug, title, author.did, author.handle, publishedAt, forumId, abstract, estimatedDurationMinutes,
    presentationLanguage, editedAt ?? null, Date.parse(publishedAt), publicationOrder,
  ]
}

export function openAppView(path: string, repoDid: string, forumCollection: string, talkCollection: string) {
  const db = new DatabaseSync(path)
  // Versioned table names allow an incompatible projection to be rebuilt without interpreting its rows.
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS app_view_v1_snapshot (
        singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
        version INTEGER NOT NULL,
        repoDid TEXT NOT NULL,
        forumCollection TEXT NOT NULL,
        talkCollection TEXT NOT NULL,
        cid TEXT
      ) STRICT;
      CREATE TABLE IF NOT EXISTS app_view_v1_forums (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        description TEXT,
        creatorDid TEXT NOT NULL,
        creatorHandle TEXT NOT NULL
      ) STRICT;
      CREATE TABLE IF NOT EXISTS app_view_v1_talks (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL,
        title TEXT NOT NULL,
        authorDid TEXT NOT NULL,
        authorHandle TEXT NOT NULL,
        publishedAt TEXT NOT NULL,
        forumId TEXT NOT NULL REFERENCES app_view_v1_forums(id),
        abstract TEXT NOT NULL,
        estimatedDurationMinutes INTEGER NOT NULL,
        presentationLanguage TEXT NOT NULL,
        editedAt TEXT,
        publishedTimestamp INTEGER NOT NULL,
        publicationOrder INTEGER NOT NULL,
        UNIQUE (forumId, slug)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS app_view_v1_talk_order
        ON app_view_v1_talks (forumId, publishedTimestamp DESC, publicationOrder DESC, ${summaryColumns});
    `)
  } catch (error) {
    db.close()
    throw error
  }

  const readSnapshot = db.prepare(`
    SELECT cid FROM app_view_v1_snapshot
    WHERE singleton = 1 AND version = ? AND repoDid = ? AND forumCollection = ? AND talkCollection = ?
  `)
  const setSnapshot = db.prepare('INSERT OR REPLACE INTO app_view_v1_snapshot VALUES (1, ?, ?, ?, ?, ?)')
  const setCid = db.prepare('UPDATE app_view_v1_snapshot SET cid = ? WHERE singleton = 1')
  const identity = [projectionVersion, repoDid, forumCollection, talkCollection] as const
  const snapshot = () => readSnapshot.get(...identity) as { cid: string | null } | undefined

  const insertForum = db.prepare(`INSERT INTO app_view_v1_forums (${forumColumns}) VALUES (?, ?, ?, ?, ?, ?)`)
  const insertTalk = db.prepare(`INSERT INTO app_view_v1_talks (${talkColumns}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
  const upsertForum = db.prepare(`
    INSERT INTO app_view_v1_forums (${forumColumns}) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      slug = excluded.slug, name = excluded.name, description = excluded.description,
      creatorDid = excluded.creatorDid, creatorHandle = excluded.creatorHandle
  `)
  const upsertTalk = db.prepare(`
    INSERT INTO app_view_v1_talks (${talkColumns}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      slug = excluded.slug, title = excluded.title, authorDid = excluded.authorDid, authorHandle = excluded.authorHandle,
      publishedAt = excluded.publishedAt, forumId = excluded.forumId, abstract = excluded.abstract,
      estimatedDurationMinutes = excluded.estimatedDurationMinutes, presentationLanguage = excluded.presentationLanguage,
      editedAt = excluded.editedAt, publishedTimestamp = excluded.publishedTimestamp, publicationOrder = excluded.publicationOrder
  `)
  const listForums = db.prepare(`SELECT ${forumColumns} FROM app_view_v1_forums`)
  const forumNames = db.prepare('SELECT id, name FROM app_view_v1_forums')
  const forumBySlug = db.prepare(`SELECT ${forumColumns} FROM app_view_v1_forums WHERE slug = ?`)
  const forumById = db.prepare(`SELECT ${forumColumns} FROM app_view_v1_forums WHERE id = ?`)
  const listSessions = db.prepare(`
    SELECT ${summaryColumns} FROM app_view_v1_talks
    WHERE forumId = ? ORDER BY publishedTimestamp DESC, publicationOrder DESC
  `)
  const talkById = db.prepare(`
    SELECT ${summaryColumns}, ${detailColumns} FROM app_view_v1_talks WHERE id = ? AND forumId = ?
  `)

  function requireSnapshot() {
    const current = snapshot()
    if (!current) throw new AppViewUnavailable()
    return current
  }

  function transaction(write: () => void) {
    db.exec('BEGIN IMMEDIATE')
    try {
      write()
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }

  function save(previousCid: string, nextCid: string | undefined, write: () => void) {
    transaction(() => {
      const current = requireSnapshot()
      write()
      // A confirmed row may be shown even when the repository has other changes to reconcile.
      setCid.run(current.cid === previousCid ? nextCid ?? null : null)
    })
  }

  const forumQueries: ForumQueries = {
    async listForums() {
      requireSnapshot()
      return (listForums.all() as ForumRow[]).map(readForum).sort((left, right) => left.name.localeCompare(right.name))
    },
    async findForumByName(name) {
      requireSnapshot()
      for (const candidate of forumNames.iterate() as Iterable<Pick<ForumRow, 'id' | 'name'>>) {
        if (forumNamesMatch(candidate.name, name)) return readForum(forumById.get(candidate.id) as ForumRow)
      }
      return null
    },
    async findForumBySlug(slug) {
      requireSnapshot()
      const forum = forumBySlug.get(slug) as ForumRow | undefined
      return forum ? readForum(forum) : null
    },
  }

  const sessionQueries: SessionQueries = {
    async listSessions(forumId) {
      requireSnapshot()
      if (!forumById.get(forumId)) return null
      return (listSessions.all(forumId) as SummaryRow[]).map(readSummary)
    },
    async readSession(forumId, sessionId) {
      requireSnapshot()
      const talk = talkById.get(sessionId, forumId) as TalkRow | undefined
      if (!talk) return null
      const forum = forumById.get(forumId) as ForumRow
      return { forum: readForum(forum), session: readTalk(talk) }
    },
  }

  return {
    forumQueries,
    sessionQueries,
    close() {
      if (db.isOpen) db.close()
    },
    ready: () => snapshot() !== undefined,
    head: () => snapshot()?.cid ?? null,
    replace({ cid, forums, talks }: Snapshot) {
      transaction(() => {
        db.exec('DELETE FROM app_view_v1_talks; DELETE FROM app_view_v1_forums;')
        for (const forum of forums) insertForum.run(...forumValues(forum))
        for (const talk of talks) insertTalk.run(...talkValues(talk))
        setSnapshot.run(...identity, cid)
      })
    },
    saveForum(forum: Forum, previousCid: string, nextCid: string | undefined) {
      save(previousCid, nextCid, () => { upsertForum.run(...forumValues(forum)) })
    },
    saveTalk(talk: IndexedTalk, previousCid: string, nextCid: string | undefined) {
      save(previousCid, nextCid, () => { upsertTalk.run(...talkValues(talk)) })
    },
  }
}
