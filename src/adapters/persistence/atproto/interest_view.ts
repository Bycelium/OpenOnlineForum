import { DatabaseSync } from 'node:sqlite'
import type { InterestQueries } from '../../../ports/queries/interest_queries.ts'
import type { SessionQueries } from '../../../ports/queries/session_queries.ts'

/** Each target includes the app repository and namespace, independent of forum snapshot rebuilds. */
export function openInterestView(path: string, target: string, sessions: SessionQueries) {
  const db = new DatabaseSync(path)
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS participants (
        target TEXT NOT NULL, did TEXT NOT NULL, PRIMARY KEY (target, did)
      ) STRICT;
      CREATE TABLE IF NOT EXISTS bookmarks (
        target TEXT NOT NULL, did TEXT NOT NULL, sessionId TEXT NOT NULL,
        PRIMARY KEY (target, did, sessionId),
        FOREIGN KEY (target, did) REFERENCES participants(target, did)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS bookmarks_by_session ON bookmarks(target, sessionId, did);
    `)
  } catch (error) {
    db.close()
    throw error
  }

  const register = db.prepare('INSERT OR IGNORE INTO participants VALUES (?, ?)')
  const participants = db.prepare('SELECT did FROM participants WHERE target = ?')
  const add = db.prepare('INSERT OR IGNORE INTO bookmarks VALUES (?, ?, ?)')
  const remove = db.prepare('DELETE FROM bookmarks WHERE target = ? AND did = ? AND sessionId = ?')
  const clear = db.prepare('DELETE FROM bookmarks WHERE target = ? AND did = ?')
  const counts = db.prepare(`
    SELECT count(*) + 1 AS count, max(did = ?) AS marked FROM bookmarks
    WHERE target = ? AND sessionId = ? AND did != ?
  `)
  const interestQueries: InterestQueries = {
    async listInterests(forumId, viewerDid) {
      const summaries = await sessions.listSessions(forumId)
      if (!summaries) return null
      return summaries.map(({ id, author }) => {
        const row = counts.get(viewerDid ?? null, target, id, author.did)!
        return { sessionId: id, count: row.count as number, interested: viewerDid === author.did || row.marked === 1 }
      })
    },
  }

  return {
    interestQueries,
    register(did: string) {
      register.run(target, did)
    },
    participants() {
      return participants.all(target).map(row => row.did as string)
    },
    save(did: string, sessionId: string, interested: boolean) {
      const statement = interested ? add : remove
      statement.run(target, did, sessionId)
    },
    replace(did: string, ids: Set<string>) {
      db.exec('BEGIN IMMEDIATE')
      try {
        clear.run(target, did)
        for (const id of ids) add.run(target, did, id)
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    close() { db.close() },
  }
}
