import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseLocalMailConfig } from '../../../../src/adapters/email/lettermint/config.ts'

const settings = {
  LETTERMINT_TOKEN: 'project-token',
  LETTERMINT_BROADCAST_ROUTE: 'forum-digests',
  LETTERMINT_TRANSACTIONAL_ROUTE: 'forum-rejoins',
  MAIL_FROM: 'Open Online Forums <forums@example.org>',
  MAIL_REPLY_TO: ' Forums@example.org ',
  MAIL_POSTAL_ADDRESS: '10 Forum Street, Suite #4 = West',
}

function envFile(overrides: Partial<typeof settings> = {}) {
  return Object.entries({ ...settings, ...overrides })
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}='${value}'`)
    .join('\r\n')
}

const expected = {
  token: 'project-token',
  broadcastRoute: 'forum-digests',
  transactionalRoute: 'forum-rejoins',
  from: 'Open Online Forums <forums@example.org>',
  replyTo: 'forums@example.org',
  postalAddress: '10 Forum Street, Suite #4 = West',
}

test('reads local dotenv settings with literal punctuation, display names, comments and normalized mailboxes', () => {
  assert.deepEqual(parseLocalMailConfig('# mail delivery settings\r\n' + envFile()), expected)
  for (const from of ['forums@example.org', '"Forums, Ltd." <forums@example.org>']) {
    assert.deepEqual(parseLocalMailConfig(envFile({ MAIL_FROM: from })), { ...expected, from })
  }
  const postalAddress = '42 O\'Brien "Annex" #2 = West'
  const input = envFile({ MAIL_POSTAL_ADDRESS: undefined }) + '\nMAIL_POSTAL_ADDRESS=`' + postalAddress + '`'
  assert.deepEqual(parseLocalMailConfig(input), { ...expected, postalAddress })
})

test('rejects missing or unsafe settings without exposing their values', () => {
  for (const [overrides, message] of [
    [{ MAIL_FROM: undefined }, /MAIL_FROM/],
    [{ MAIL_REPLY_TO: undefined }, /MAIL_REPLY_TO/],
    [{ MAIL_POSTAL_ADDRESS: undefined }, /MAIL_POSTAL_ADDRESS/],
    [{ LETTERMINT_BROADCAST_ROUTE: undefined }, /LETTERMINT_BROADCAST_ROUTE/],
    [{ LETTERMINT_TRANSACTIONAL_ROUTE: undefined }, /LETTERMINT_TRANSACTIONAL_ROUTE/],
    [{ LETTERMINT_TOKEN: 'fake secret' }, /LETTERMINT_TOKEN/],
    [{ LETTERMINT_TOKEN: 'fake\nsecret' }, /LETTERMINT_TOKEN/],
    [{ MAIL_FROM: 'sender@example.org\r\nBcc: someone@example.org' }, /MAIL_FROM/],
    [{ MAIL_FROM: 'from <invalid-address>' }, /MAIL_FROM/],
    [{ MAIL_FROM: 'from < forums@example.org>' }, /MAIL_FROM/],
    [{ MAIL_FROM: 'two@example.org, other@example.org' }, /MAIL_FROM/],
    [{ MAIL_REPLY_TO: 'invalid-address' }, /MAIL_REPLY_TO/],
    [{ LETTERMINT_BROADCAST_ROUTE: 'space here' }, /route slugs/],
    [{ LETTERMINT_TRANSACTIONAL_ROUTE: 'space here' }, /route slugs/],
    [{ LETTERMINT_TRANSACTIONAL_ROUTE: 'Forum-Digests' }, /separate/],
    [{ MAIL_POSTAL_ADDRESS: 'fake\x00address' }, /MAIL_POSTAL_ADDRESS/],
  ] as const) {
    assert.throws(() => parseLocalMailConfig(envFile(overrides)), (error: unknown) =>
      error instanceof Error && message.test(error.message) && !/fake|someone@example\.org/.test(error.message))
  }
  assert.throws(() => parseLocalMailConfig(envFile() + '\nLETTERMINT_WEBHOOK_SECRET='), /LETTERMINT_WEBHOOK_SECRET/)
})

test('disables local delivery without a token and ignores a legacy recipient', () => {
  assert.equal(parseLocalMailConfig(JSON.stringify(settings)), undefined)
  assert.equal(parseLocalMailConfig(envFile({ LETTERMINT_TOKEN: undefined })), undefined)
  assert.equal(parseLocalMailConfig(envFile({ LETTERMINT_TOKEN: ' ' })), undefined)
  assert.deepEqual(parseLocalMailConfig(envFile() + "\nMAIL_TEST_RECIPIENT='invalid legacy value'"), expected)
})
