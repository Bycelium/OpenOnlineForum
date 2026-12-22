import assert from 'node:assert/strict'
import { execFile } from 'node:child_process'
import { mkdtempDisposable, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { promisify } from 'node:util'
import { readHostedConfig } from '../../production/config.ts'
import { hostedMailTestEnvironment, testHostedMail } from '../support/hosted_mail.ts'

function hostedEnvironment(directory: string) {
  return {
    ORIGIN: 'https://forums.example.org',
    PDS_URL: 'https://pds.example.org',
    PDS_DID: 'did:plc:ewvi7nxzyoun6zhxrhs64oiz',
    PDS_APP_PASSWORD: 'pds-password-for-tests',
    LEXICON_NAMESPACE: 'org.openonlineforums',
    ...hostedMailTestEnvironment(directory),
  }
}

test('loads the whole hosted configuration through the Node env file option', async () => {
  await using directory = await mkdtempDisposable(join(tmpdir(), 'forum-hosted-env-'))
  const file = join(directory.path, '.env')
  const env = {
    ...hostedEnvironment(directory.path),
    MAIL_FROM: '"Forums, Ltd." <digest@example.org>',
    MAIL_POSTAL_ADDRESS: '100 #Example Avenue = East',
    PDS_APP_PASSWORD: 'password#with=$punctuation',
  }
  const contents = Object.entries(env).map(([key, value]) => `${key}='${value}'`).join('\n')
  await writeFile(file, contents, { mode: 0o600 })
  const configUrl = new URL('../../production/config.ts', import.meta.url)
  const script = `
    import assert from 'node:assert/strict'
    import { readHostedConfig } from ${JSON.stringify(configUrl.href)}
    const config = readHostedConfig(process.env)
    assert.equal(config.origin, 'https://forums.example.org')
    assert.equal(config.pds.password, 'password#with=$punctuation')
    assert.equal(config.mail.from, '"Forums, Ltd." <digest@example.org>')
    assert.equal(config.mail.postalAddress, '100 #Example Avenue = East')
    assert.equal(config.mail.webhookSecret, 'signing-secret-for-tests')
  `
  const { stdout, stderr } = await promisify(execFile)(
    process.execPath, [`--env-file=${file}`, '--input-type=module', '-e', script], { env: {} },
  )
  assert.equal(stdout + stderr, '')
})

test('validates flat mail settings and requires a persistent hosted database path', () => {
  const env = hostedEnvironment(tmpdir())
  assert.deepEqual(readHostedConfig(env).mail, {
    ...testHostedMail, databaseFile: env.MAIL_DATABASE_FILE,
  })
  assert.throws(() => readHostedConfig({ ...env, MAIL_DATABASE_FILE: undefined }), /MAIL_DATABASE_FILE is required/)
  assert.throws(() => readHostedConfig({ ...env, MAIL_DATABASE_FILE: ':memory:' }), /absolute file path/)
  for (const webhookSecret of [undefined, '', ' fake-secret ', 'fake secret', 'fake\nsecret']) {
    assert.throws(
      () => readHostedConfig({ ...env, LETTERMINT_WEBHOOK_SECRET: webhookSecret }),
      (error: unknown) => error instanceof Error && /LETTERMINT_WEBHOOK_SECRET/.test(error.message) && !error.message.includes('fake'),
    )
  }
  assert.throws(() => readHostedConfig({ ...env, MAIL_TEST_RECIPIENT: '' }), /MAIL_TEST_RECIPIENT/)
})
