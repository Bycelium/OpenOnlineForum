import assert from 'node:assert/strict'
import { mkdtempDisposable, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { readDemoMail } from '../../demo/mail.ts'
import type { ForumEmailMessage } from '../../src/ports/forum_email_delivery.ts'

const message: ForumEmailMessage = {
  kind: 'digest', key: 'private-key', from: 'forums@example.org', to: 'ok@lettermint.dev',
  replyTo: 'forums@example.org', subject: 'private-subject', text: 'private-text', html: '<p>private-html</p>',
}

test('delivery results link to preview and explain the next step without exposing message data', async context => {
  await using fixture = await mkdtempDisposable(join(tmpdir(), 'demo-mail-'))
  const file = join(fixture.path, 'synthetic-config')
  await writeFile(file, [
    'MAIL_FROM=forums@example.org', 'MAIL_REPLY_TO=forums@example.org', 'MAIL_POSTAL_ADDRESS=Test address',
    'LETTERMINT_TOKEN=private-token', 'LETTERMINT_BROADCAST_ROUTE=broadcast', 'LETTERMINT_TRANSACTIONAL_ROUTE=outgoing',
  ].join('\n'))
  let response = Response.json({ message_id: 'private-provider-id', status: 'pending' }, { status: 202 })
  context.mock.method(globalThis, 'fetch', async () => response.clone())
  const lines: string[] = []
  context.mock.method(console, 'log', (...args: unknown[]) => { lines.push(args.join(' ')) })
  context.mock.method(console, 'error', (...args: unknown[]) => { lines.push(args.join(' ')) })
  const mail = await readDemoMail(pathToFileURL(file))
  assert.ok(mail)

  for (const kind of ['digest', 'rejoin'] as const) {
    lines.length = 0
    assert.equal((await mail.sender.send({ ...message, kind })).status, 'accepted')
    assert.ok(lines.includes('https://app.lettermint.co/emails'))
    assert.match(lines.join('\n'), /latest.*ok@lettermint\.dev/i)
    assert.match(lines.join('\n'), /preview/i)
    assert.match(lines.join('\n'), kind === 'digest' ? /unsubscribe/i : /confirm rejoin/i)
    assert.doesNotMatch(lines.join('\n'), /private-(?:key|subject|text|html|token|provider-id)/)
  }

  for (const [status, body, expected] of [
    [503, {}, 'unknown'],
    [409, {}, 'held'],
  ] as const) {
    lines.length = 0
    response = Response.json(body, { status })
    assert.equal((await mail.sender.send(message)).status, expected)
    assert.ok(lines.includes('https://app.lettermint.co/emails'))
    assert.match(lines.join('\n'), /unconfirmed/i)
    assert.match(lines.join('\n'), /Lettermint:/)
  }
})
