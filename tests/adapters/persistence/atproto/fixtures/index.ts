import { fork, type ChildProcess } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPdsClient } from '../../../../../src/adapters/persistence/atproto/pds_client.ts'
import type { Account } from '../../../../../src/domain/account.ts'

interface TestPdsDetails {
  readonly service: string
  readonly repoDid: string
  readonly password: string
  readonly participantPasswords: Readonly<Record<string, string>>
  readonly accounts: {
    readonly alice: Account
    readonly bob: Account
    readonly founder: Account
  }
}

export interface TestPds extends TestPdsDetails {
  close(): Promise<void>
}

export function participantClients({ service, participantPasswords }: Pick<TestPds, 'service' | 'participantPasswords'>) {
  return new Map(Object.entries(participantPasswords).map(([repoDid, password]) =>
    [repoDid, createPdsClient({ service, repoDid, password })],
  ))
}

export async function startTestPds(): Promise<TestPds> {
  const directory = await mkdtemp(join(tmpdir(), 'open-online-forum-pds-'))
  let child: ChildProcess
  try {
    child = fork(fileURLToPath(new URL('./run.mjs', import.meta.url)), [directory], {
      env: { TMPDIR: directory, TMP: directory, TEMP: directory, LOG_ENABLED: 'false' },
      execArgv: ['--dns-result-order=ipv4first'],
      stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
    })
  } catch (error) {
    await rm(directory, { recursive: true, force: true })
    throw error
  }

  let diagnostic = ''
  child.stderr?.setEncoding('utf8').on('data', (chunk: string) => {
    diagnostic = (diagnostic + chunk).slice(-4096)
  })
  const exited = new Promise<number | NodeJS.Signals | null>(resolve => {
    child.once('exit', (code, signal) => resolve(code ?? signal))
    child.once('error', () => resolve(null))
  })

  let closing: typeof exited | undefined
  function stop() {
    return closing ??= (async () => {
      if (child.connected) child.disconnect()
      const timeout = setTimeout(() => child.kill('SIGKILL'), 5_000).unref()
      try {
        return await exited
      } finally {
        clearTimeout(timeout)
        child.stderr?.destroy()
        await rm(directory, { recursive: true, force: true })
      }
    })()
  }

  try {
    const [details] = await Promise.race([
      once(child, 'message', { signal: AbortSignal.timeout(30_000) }),
      exited.then(status => {
        throw new Error(`The local PDS exited before it was ready (${status}).\n${diagnostic.trim()}`)
      }),
    ])
    return {
      ...(details as TestPdsDetails),
      async close() {
        const status = await stop()
        if (status !== 0) throw new Error(`The local PDS exited with ${status}.\n${diagnostic.trim()}`)
      },
    }
  } catch (error) {
    await stop()
    throw error
  }
}
