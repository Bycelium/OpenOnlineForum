import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runHostedMailWorker } from '../../production/mail_worker.ts'

test('the hosted worker scans once per elapsed cutoff and polls only the outbox between scans', async () => {
  const controller = new AbortController()
  const ticks = [
    '2026-12-21T15:59:00Z',
    '2026-12-21T16:00:00Z',
    '2026-12-21T16:01:00Z',
    '2026-12-22T10:00:00Z',
    '2026-12-22T16:00:00Z',
  ]
  const preparations: boolean[] = []
  let tick = 0
  let running = false

  await runHostedMailWorker({
    signal: controller.signal,
    now: () => new Date(ticks[tick]),
    store: { quotaDeferredUntil: () => undefined },
    emails: {
      async run({ prepareDigests } = {}) {
        assert.equal(running, false)
        running = true
        preparations.push(prepareDigests ?? true)
        await Promise.resolve()
        running = false
      },
    },
    async pause() {
      assert.equal(running, false)
      if (++tick === ticks.length) controller.abort()
    },
    onFailure() { assert.fail('A scheduled tick failed') },
  })
  assert.deepEqual(preparations, [true, true, false, false, true])
})

test('quota preserves the scheduled scan and a failed scan is retried before the cutoff is marked complete', async () => {
  const controller = new AbortController()
  const attempts: boolean[] = []
  const ticks = [
    '2026-12-21T16:00:00Z',
    '2026-12-21T16:30:00Z',
    '2026-12-21T16:31:00Z',
    '2026-12-21T16:32:00Z',
  ]
  let tick = 0
  let failures = 0

  await runHostedMailWorker({
    signal: controller.signal,
    now: () => new Date(ticks[tick]),
    store: { quotaDeferredUntil: () => '2026-12-21T16:30:00.000Z' },
    emails: {
      async run({ prepareDigests } = {}) {
        attempts.push(prepareDigests ?? true)
        if (attempts.length === 1) throw new Error('The public projection is unavailable')
      },
    },
    async pause() {
      if (++tick === ticks.length) controller.abort()
    },
    onFailure() { failures++ },
  })
  assert.deepEqual(attempts, [true, true, false])
  assert.equal(failures, 1)
})

test('the hosted worker stops when shutdown interrupts a poll', async () => {
  const controller = new AbortController()
  let attempts = 0
  await runHostedMailWorker({
    signal: controller.signal,
    store: { quotaDeferredUntil: () => undefined },
    emails: {
      async run() {
        attempts++
        controller.abort()
      },
    },
    onFailure() { assert.fail('Shutdown is not an operational failure') },
  })
  assert.equal(attempts, 1)
})
