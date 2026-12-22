import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtempDisposable, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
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

test('local setup fills only missing or blank fields and preserves the completed file on rerun', async () => {
  await using directory = await mkdtempDisposable(join(tmpdir(), 'forum-setup-'))
  const file = join(directory.path, '.env')
  const unrelated = "# Keep this comment\nOTHER_SETTING='keep # and = signs'"
  await writeFile(file, unrelated + '\n' + envFile({
    LETTERMINT_BROADCAST_ROUTE: ' ',
    MAIL_REPLY_TO: undefined,
  }), { mode: 0o600 })

  const installer = fileURLToPath(new URL('../../../../infra/setup.sh', import.meta.url))
  const setup = () => promisify(execFile)('bash', ['-c', String.raw`
    source "$1"
    git() { printf '%s\n' 'git-user@example.org'; }
    prompt_env_entry() {
      printf 'Requested %s\n' "$1" >&2
      case "$1" in
        LETTERMINT_BROADCAST_ROUTE|MAIL_REPLY_TO) write_env_entry "$1" "$3" ;;
        *) return 1 ;;
      esac
    }
    setup_local "$2"
  `, 'test-setup', installer, file], { cwd: directory.path, timeout: 10_000 })

  const result = await setup()
  assert.deepEqual(result.stderr.match(/^Requested .+$/gm)?.sort(), [
    'Requested LETTERMINT_BROADCAST_ROUTE',
    'Requested MAIL_REPLY_TO',
  ])
  const completed = await readFile(file, 'utf8')
  assert.ok(completed.includes(unrelated))
  assert.deepEqual(parseLocalMailConfig(completed), { ...expected, broadcastRoute: 'broadcast' })

  const rerun = await setup()
  assert.doesNotMatch(rerun.stderr, /^Requested /m)
  assert.equal(await readFile(file, 'utf8'), completed)
  for (const output of [result.stdout, result.stderr, rerun.stdout, rerun.stderr]) {
    assert.ok(!output.includes(settings.LETTERMINT_TOKEN))
  }
})

test('local setup rejects an unsafe supplied token without changing the file', async () => {
  await using directory = await mkdtempDisposable(join(tmpdir(), 'forum-setup-invalid-'))
  const file = join(directory.path, '.env')
  const input = envFile({ LETTERMINT_TOKEN: 'unsafe token' })
  await writeFile(file, input, { mode: 0o600 })
  const installer = fileURLToPath(new URL('../../../../infra/setup.sh', import.meta.url))
  await assert.rejects(promisify(execFile)('bash', ['-c', String.raw`
    source "$1"
    setup_local "$2"
  `, 'test-setup', installer, file], { cwd: directory.path, timeout: 10_000 }), (error: unknown) => {
    const failure = error as { stderr: string }
    return /Set LETTERMINT_TOKEN to a credential without spaces\./.test(failure.stderr) && !failure.stderr.includes('unsafe token')
  })
  assert.equal(await readFile(file, 'utf8'), input)
})
