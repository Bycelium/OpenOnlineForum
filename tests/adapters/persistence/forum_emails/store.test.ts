import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { createForumEmailStore } from '../../../../src/adapters/persistence/forum_emails/index.ts'
import { createForumEmails } from '../../../../src/use_cases/forum_emails/forum_emails.ts'

test('opening an incompatible database fails and rollback discards partial writes', async t => {
  const folder = mkdtempSync(join(tmpdir(), 'open-forum-mail-schema-'))
  t.after(() => rmSync(folder, { recursive: true, force: true }))
  const path = join(folder, 'mail.sqlite')
  const incompatible = new DatabaseSync(path)
  incompatible.exec('CREATE TABLE forum_email_subscriptions (id TEXT PRIMARY KEY) STRICT')
  incompatible.close()
  assert.throws(() => createForumEmailStore(path), /no such column/)

  const store = createForumEmailStore()
  t.after(() => store.close())
  assert.throws(() => store.transaction(transaction => {
    transaction.suppress('reader@example.org')
    throw new Error('write failed')
  }), /write failed/)
  assert.equal(store.transaction(transaction => transaction.isSuppressed('reader@example.org')), false)
  const emails = createForumEmails({
    store, origin: 'https://forum.example.org', from: 'Open Online Forums <forum@example.org>',
    replyTo: 'help@example.org', postalAddress: 'Address',
    forumQueries: { async listForums() { throw new Error('No subscriptions to prepare') } },
    sessionQueries: { async listSessions() { throw new Error('No delivery to retry') } },
    sender: { async send() { throw new Error('No delivery to send') } },
  })
  await emails.run()
  store.close()
})
