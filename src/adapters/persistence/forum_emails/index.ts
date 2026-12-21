import { DatabaseSync, type StatementSync } from 'node:sqlite'
import type { ForumEmailDelivery, ForumEmailRejoin, ForumSubscription } from '../../../domain/forum_email.ts'
import type { ForumEmailStore, ForumEmailTransaction } from '../../../ports/repositories/forum_email_store.ts'

type RecordRow = { record: string }

function readRecord<T>(statement: StatementSync, ...parameters: string[]): T | null {
  const row = statement.get(...parameters) as RecordRow | undefined
  return row ? JSON.parse(row.record) as T : null
}

function readRecords<T>(statement: StatementSync, ...parameters: string[]): T[] {
  return (statement.all(...parameters) as RecordRow[]).map(row => JSON.parse(row.record) as T)
}

export function createForumEmailStore(filename = ':memory:'): ForumEmailStore {
  const db = new DatabaseSync(filename, { timeout: 5000 })
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS forum_email_subscriptions (
        id TEXT PRIMARY KEY,
        forum_id TEXT NOT NULL,
        email TEXT NOT NULL,
        stopped_at TEXT,
        record TEXT NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS latest_forum_email_subscription
        ON forum_email_subscriptions (forum_id, email);
      CREATE UNIQUE INDEX IF NOT EXISTS active_forum_email_subscription
        ON forum_email_subscriptions (forum_id, email) WHERE stopped_at IS NULL;

      CREATE TABLE IF NOT EXISTS forum_email_rejoins (
        id TEXT PRIMARY KEY,
        forum_id TEXT NOT NULL,
        email TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        confirmed_at TEXT,
        record TEXT NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS pending_forum_email_rejoin
        ON forum_email_rejoins (forum_id, email, expires_at) WHERE confirmed_at IS NULL;

      CREATE TABLE IF NOT EXISTS forum_email_outbox (
        key TEXT PRIMARY KEY,
        forum_id TEXT NOT NULL,
        email TEXT NOT NULL,
        kind TEXT NOT NULL,
        status TEXT NOT NULL,
        next_attempt_at TEXT NOT NULL,
        provider_message_id TEXT UNIQUE,
        record TEXT NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS forum_digest_history
        ON forum_email_outbox (forum_id, email) WHERE kind = 'digest';
      CREATE INDEX IF NOT EXISTS due_forum_email
        ON forum_email_outbox (next_attempt_at) WHERE status IN ('ready', 'retry', 'replay');

      CREATE TABLE IF NOT EXISTS forum_email_suppressions (email TEXT PRIMARY KEY) STRICT;
      CREATE TABLE IF NOT EXISTS forum_email_feedback (id TEXT PRIMARY KEY) STRICT;
      CREATE TABLE IF NOT EXISTS forum_email_quota (singleton INTEGER PRIMARY KEY CHECK (singleton = 1), until TEXT NOT NULL) STRICT;
    `)
  } catch (error) {
    db.close()
    throw error
  }
  const subscriptionById = db.prepare('SELECT record FROM forum_email_subscriptions WHERE id = ?')
  const latestSubscription = db.prepare(`
    SELECT record FROM forum_email_subscriptions WHERE forum_id = ? AND email = ? ORDER BY rowid DESC LIMIT 1
  `)
  const activeSubscriptions = db.prepare('SELECT record FROM forum_email_subscriptions WHERE stopped_at IS NULL ORDER BY rowid')
  const saveSubscription = db.prepare(`
    INSERT INTO forum_email_subscriptions VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET stopped_at = excluded.stopped_at, record = excluded.record
  `)
  const rejoinById = db.prepare('SELECT record FROM forum_email_rejoins WHERE id = ?')
  const pendingRejoin = db.prepare(`
    SELECT 1 FROM forum_email_rejoins WHERE forum_id = ? AND email = ? AND expires_at > ? AND confirmed_at IS NULL
  `)
  const saveRejoin = db.prepare(`
    INSERT INTO forum_email_rejoins VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET confirmed_at = excluded.confirmed_at, record = excluded.record
  `)
  const deliveryByKey = db.prepare('SELECT record FROM forum_email_outbox WHERE key = ?')
  const deliveryByProviderId = db.prepare('SELECT record FROM forum_email_outbox WHERE provider_message_id = ?')
  const digestHistory = db.prepare(`
    SELECT record FROM forum_email_outbox WHERE forum_id = ? AND email = ? AND kind = 'digest'
  `)
  const dueDeliveries = db.prepare(`
    SELECT record FROM forum_email_outbox
    WHERE status IN ('ready', 'retry', 'replay') AND next_attempt_at <= ? ORDER BY rowid
  `)
  const saveDelivery = db.prepare(`
    INSERT INTO forum_email_outbox VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      status = excluded.status, next_attempt_at = excluded.next_attempt_at,
      provider_message_id = excluded.provider_message_id, record = excluded.record
  `)
  const isSuppressed = db.prepare('SELECT 1 FROM forum_email_suppressions WHERE email = ?')
  const suppress = db.prepare('INSERT OR IGNORE INTO forum_email_suppressions VALUES (?)')
  const recordFeedback = db.prepare('INSERT OR IGNORE INTO forum_email_feedback VALUES (?)')
  const quota = db.prepare('SELECT until FROM forum_email_quota WHERE singleton = 1')
  const deferForQuota = db.prepare('INSERT OR REPLACE INTO forum_email_quota VALUES (1, ?)')

  const subscription = (id: string) => readRecord<ForumSubscription>(subscriptionById, id)
  const rejoin = (id: string) => readRecord<ForumEmailRejoin>(rejoinById, id)
  const records: ForumEmailTransaction = {
    subscription,
    rejoin,
    latestSubscription: (forumId, email) => readRecord<ForumSubscription>(latestSubscription, forumId, email),
    hasPendingRejoin: (forumId, email, at) => Boolean(pendingRejoin.get(forumId, email, at)),
    isSuppressed: email => Boolean(isSuppressed.get(email)),
    digestHistory: (forumId, email) => readRecords<ForumEmailDelivery>(digestHistory, forumId, email),
    delivery: key => readRecord<ForumEmailDelivery>(deliveryByKey, key),
    deliveryByProviderId: id => readRecord<ForumEmailDelivery>(deliveryByProviderId, id),
    saveSubscription(record) {
      saveSubscription.run(record.id, record.forumId, record.email, record.stoppedAt ?? null, JSON.stringify(record))
    },
    saveRejoin(record) {
      saveRejoin.run(record.id, record.forumId, record.email, record.expiresAt, record.confirmedAt ?? null, JSON.stringify(record))
    },
    saveDelivery(delivery) {
      const { message, forumId, status, nextAttemptAt, providerMessageId } = delivery
      saveDelivery.run(message.key, forumId, message.to, message.kind, status, nextAttemptAt, providerMessageId ?? null, JSON.stringify(delivery))
    },
    suppress(email) { suppress.run(email) },
    recordFeedbackId(id) { return recordFeedback.run(id).changes === 1 },
    deferForQuota(until) { deferForQuota.run(until) },
  }

  return {
    subscription,
    rejoin,
    quotaDeferredUntil: () => (quota.get() as { until: string } | undefined)?.until,
    activeSubscriptions: () => readRecords<ForumSubscription>(activeSubscriptions),
    dueDeliveries: at => readRecords<ForumEmailDelivery>(dueDeliveries, at),
    transaction(write) {
      db.exec('BEGIN IMMEDIATE')
      try {
        const result = write(records)
        db.exec('COMMIT')
        return result
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    close() {
      if (db.isOpen) db.close()
    },
  }
}
