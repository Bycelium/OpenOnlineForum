import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { test } from 'node:test'
import { createLettermintSender } from '../../../../src/adapters/email/lettermint/sender.ts'
import { createLettermintWebhook } from '../../../../src/adapters/email/lettermint/webhook.ts'
import type { ForumEmailFeedback, ForumEmailMessage } from '../../../../src/ports/forum_email_delivery.ts'

const message: ForumEmailMessage = {
  kind: 'digest',
  key: 'opaque-delivery-id',
  from: 'Open Online Forums <forums@example.org>',
  to: 'reader@example.net',
  replyTo: 'forums@example.org',
  subject: 'New sessions in Ocean Science',
  text: 'Read new sessions',
  html: '<p>Read new sessions</p>',
  oneClickUnsubscribeUrl: 'https://forums.example.org/api/email/forum/one-click?token=opaque-token',
  listId: '<ocean-science.forums.example.org>',
}

const senderOptions = {
  token: 'test-project-token',
  broadcastRoute: 'forum-digests',
  transactionalRoute: 'forum-rejoins',
}

test('send a private broadcast digest with app-owned unsubscribe and no tracking', async () => {
  const requests: Request[] = []
  const diagnostics: string[] = []
  const sender = createLettermintSender({
    ...senderOptions,
    onDiagnostic: message => diagnostics.push(message),
    fetch: async (input, init) => {
      requests.push(new Request(input, init))
      return Response.json({ message_id: 'provider-id', status: 'pending' }, { status: 202 })
    },
  })

  for (let attempt = 0; attempt < 2; attempt++) {
    assert.deepEqual(await sender.send(message), { status: 'accepted', providerMessageId: 'provider-id' })
  }
  assert.deepEqual(diagnostics, [])

  const [first, retry] = requests
  assert.equal(first.url, 'https://api.lettermint.co/v1/send')
  assert.equal(first.method, 'POST')
  assert.equal(first.redirect, 'error')
  assert.equal(first.headers.get('x-lettermint-token'), 'test-project-token')
  assert.equal(first.headers.get('idempotency-key'), message.key)
  assert.equal(retry.headers.get('idempotency-key'), message.key)
  const firstBody = await first.text()
  assert.deepEqual(JSON.parse(firstBody), {
    from: message.from,
    to: [message.to],
    reply_to: [message.replyTo],
    subject: message.subject,
    text: message.text,
    html: message.html,
    route: 'forum-digests',
    metadata: { oof_delivery_id: message.key },
    settings: { track_opens: false, track_clicks: false },
    headers: {
      'List-Unsubscribe': '<https://forums.example.org/api/email/forum/one-click?token=opaque-token>',
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
      'List-ID': message.listId,
    },
  })
  assert.equal(await retry.text(), firstBody)
})

test('use the transactional route and omit broadcast headers for a rejoin', async () => {
  const sender = createLettermintSender({
    ...senderOptions,
    fetch: async (input, init) => {
      const payload = await new Request(input, init).json() as Record<string, unknown>
      assert.equal(payload.route, 'forum-rejoins')
      assert.equal(payload.headers, undefined)
      assert.deepEqual(payload.settings, { track_opens: false, track_clicks: false })
      return Response.json({ message_id: 'rejoin-id', status: 'pending' }, { status: 202 })
    },
  })
  assert.deepEqual(await sender.send({
    ...message,
    kind: 'rejoin',
    oneClickUnsubscribeUrl: undefined,
    listId: undefined,
  }), { status: 'accepted', providerMessageId: 'rejoin-id' })
})

test('preserve the meaning of provider rejections and missing acceptance receipts', async () => {
  const cases = [
    [200, null, 'unknown'],
    [202, 'malformed', 'unknown'],
    [202, { message_id: 'provider-id' }, 'unknown'],
    [202, { message_id: '', status: 'pending' }, 'unknown'],
    [202, { message_id: 'sandbox-id', status: 'pending', sandbox: true }, 'rejected'],
    [401, null, 'rejected'],
    [403, null, 'rejected'],
    [413, null, 'rejected'],
    [422, { error: { code: 'VALIDATION_ERROR', message: 'An invalid email address was provided.' } }, 'rejected'],
    [422, { error: { code: 'VALIDATION_ERROR', message: 'Your team has reached its overage spending limit.' } }, 'quota'],
    [422, { error: { code: 'VALIDATION_ERROR', message: 'Your team has reached its monthly email limit.' } }, 'quota'],
    [429, null, 'temporary'],
    [409, { error: { code: 'IDEMPOTENCY_CONFLICT', details: { reason: 'concurrent_idempotent_requests', outcome_unknown: false } } }, 'unknown'],
    [409, { error: { code: 'IDEMPOTENCY_CONFLICT', details: { reason: 'concurrent_idempotent_requests', outcome_unknown: true } } }, 'held'],
    [409, { error: { code: 'IDEMPOTENCY_CONFLICT', details: { reason: 'invalid_idempotent_request', outcome_unknown: false } } }, 'held'],
    [409, null, 'held'],
    [500, { error: { details: { outcome_unknown: true } } }, 'held'],
    [503, null, 'unknown'],
    [408, null, 'unknown'],
  ] as const

  for (const [status, body, expected] of cases) {
    const sender = createLettermintSender({
      ...senderOptions,
      fetch: async () => typeof body === 'string' ? new Response(body, { status }) : Response.json(body, { status }),
    })
    assert.deepEqual(await sender.send(message), { status: expected }, `HTTP ${status} ${JSON.stringify(body)}`)
  }
})

test('treat a failed transport as an uncertain handoff with the same key', async () => {
  const sender = createLettermintSender({
    ...senderOptions,
    fetch: async () => { throw new TypeError('timeout') },
  })
  assert.deepEqual(await sender.send(message), { status: 'unknown' })
})

test('describe provider refusals and uncertain sends using approved codes, fields, and recovery steps', async () => {
  const privateValue = 'PRIVATE recipient@example.net test-project-token https://example.org/?token=opaque-id'
  const cases = [
    [202, { message_id: privateValue, status: 'pending', sandbox: true }, /HTTP 202.*sandbox.*dashboard.*Live/i],
    [200, null, /HTTP 200.*delivery history before retrying/i],
    [401, { error: { code: 'UNAUTHORIZED', message: privateValue } }, /HTTP 401.*UNAUTHORIZED.*LETTERMINT_TOKEN/i],
    [403, { error: { code: 'FORBIDDEN', message: privateValue } }, /HTTP 403.*FORBIDDEN.*permissions.*MAIL_FROM/i],
    [403, { error: { code: 'FEATURE_NOT_AVAILABLE' } }, /HTTP 403.*FEATURE_NOT_AVAILABLE.*sandbox/i],
    [409, { error: { code: 'IDEMPOTENCY_CONFLICT', details: { reason: 'concurrent_idempotent_requests', outcome_unknown: false } } },
      /HTTP 409.*IDEMPOTENCY_CONFLICT.*still processing.*delivery history before retrying/i],
    [409, { error: { code: 'PRIVATE_CODE', details: { outcome_unknown: true } } }, /HTTP 409.*delivery history/i],
    [422, { error: { code: 'VALIDATION_ERROR', message: privateValue, details: {
      errors: { route: [privateValue], 'from.address': [privateValue], 'to.0': [privateValue], [privateValue]: [privateValue] },
    } } }, /HTTP 422.*VALIDATION_ERROR.*route.*from.*to.*LETTERMINT_BROADCAST_ROUTE.*MAIL_FROM.*recipient/i],
    [422, { message: privateValue, errors: { reply_to: [privateValue], subject: [privateValue] } },
      /HTTP 422.*reply_to.*subject.*MAIL_REPLY_TO/i],
    [422, { error: { code: 'VALIDATION_ERROR', message: 'The route slug does not exist. ' + privateValue } },
      /HTTP 422.*VALIDATION_ERROR.*LETTERMINT_BROADCAST_ROUTE/i],
    [422, { errors: { route: [privateValue] } }, /HTTP 422.*route.*LETTERMINT_TRANSACTIONAL_ROUTE/i, 'rejoin'],
    [422, { error: { code: 'VALIDATION_ERROR', message: 'The sender domain is not verified. ' + privateValue } },
      /HTTP 422.*VALIDATION_ERROR.*MAIL_FROM/i],
    [422, { error: {
      code: 'VALIDATION_ERROR',
      message: `Recipient '${privateValue}' is not a verified team member. Unverified teams can send only to verified addresses.`,
    } }, /HTTP 422.*VALIDATION_ERROR.*Getting started.*Request verification.*verified team mailbox/i],
    [422, { error: { code: 'VALIDATION_ERROR', message: 'Your team has reached its monthly email limit. ' + privateValue } },
      /HTTP 422.*VALIDATION_ERROR.*quota/i],
    [422, { error: { code: 'PRIVATE_CODE', message: privateValue } }, /HTTP 422.*review.*project/i],
    [429, null, /HTTP 429.*rate limit.*wait before retrying/i],
    [408, null, /HTTP 408.*timed out.*delivery history before retrying/i],
    [503, { error: { details: { outcome_unknown: true } } }, /HTTP 503.*delivery history/i],
    [503, null, /HTTP 503.*delivery history before retrying/i],
    [413, '<html>' + privateValue + '</html>', /HTTP 413.*review.*project/i],
  ] as const

  for (const [status, body, expected, kind = 'digest'] of cases) {
    const diagnostics: string[] = []
    const sender = createLettermintSender({
      ...senderOptions,
      onDiagnostic: message => diagnostics.push(message),
      fetch: async () => typeof body === 'string' ? new Response(body, { status }) : Response.json(body, { status }),
    })
    await sender.send({ ...message, kind })
    assert.equal(diagnostics.length, 1, `HTTP ${status}`)
    assert.match(diagnostics[0], expected)
    assert.doesNotMatch(diagnostics[0], /PRIVATE|recipient@example\.net|test-project-token|https:\/\/|opaque-id/)
  }
})

test('describe transport errors without exposing the exception or changing the outcome', async () => {
  for (const [error, expected] of [
    [new DOMException('private timeout details', 'TimeoutError'), /timed out.*before retrying/i],
    [new TypeError('private connection details'), /connection.*before retrying/i],
    ['private network details', /connection.*before retrying/i],
  ] as const) {
    const diagnostics: string[] = []
    const sender = createLettermintSender({
      ...senderOptions,
      fetch: async () => { throw error },
      onDiagnostic: message => {
        diagnostics.push(message)
        throw new Error('logger unavailable')
      },
    })
    assert.deepEqual(await sender.send(message), { status: 'unknown' })
    assert.equal(diagnostics.length, 1)
    assert.match(diagnostics[0], expected)
    assert.doesNotMatch(diagnostics[0], /private/)
  }

  const sender = createLettermintSender({
    ...senderOptions,
    fetch: async () => Response.json(null, { status: 401 }),
    onDiagnostic: () => { throw new Error('logger unavailable') },
  })
  assert.deepEqual(await sender.send(message), { status: 'rejected' })
})

const secret = ['whsec', 'local-test'].join('_')
const eventTime = '2026-12-21T16:00:00.000Z'
const now = Date.parse(eventTime)
const currentTimestamp = String(now / 1_000)
const rawEvent = {
  id: 'provider-event-1',
  event: 'message.created',
  timestamp: eventTime,
  data: {
    message_id: 'provider-id',
    recipient: 'reader@example.net',
    subject: 'Session de l’océan',
    metadata: { oof_delivery_id: message.key },
  },
}

function webhookRequest(body: string, {
  timestamp = currentTimestamp,
  delivery = timestamp,
  signature,
}: {
  timestamp?: string
  delivery?: string
  signature?: string
} = {}): Request {
  const digest = createHmac('sha256', secret).update(`${timestamp}.`).update(body).digest('hex')
  return new Request('https://forums.example.org/api/webhooks/lettermint', {
    method: 'POST',
    headers: {
      'x-lettermint-signature': signature ?? `t=${timestamp},v1=${digest}`,
      'x-lettermint-delivery': delivery,
    },
    body,
  })
}

test('verify raw webhook bytes and map provider event, delivery, and correlation IDs', async () => {
  const feedback: ForumEmailFeedback[] = []
  const webhook = createLettermintWebhook({ secret, now: () => now, recordFeedback: (event) => { feedback.push(event); } })
  const events = {
    'message.created': 'accepted',
    'message.sent': 'accepted',
    'message.delivered': 'accepted',
    'message.soft_bounced': 'accepted',
    'message.hard_bounced': 'hard_bounce',
    'message.spam_complaint': 'complaint',
  }

  for (const [event, kind] of Object.entries(events)) {
    const body = JSON.stringify({ ...rawEvent, event, id: event }, null, 2)
    const response = await webhook(webhookRequest(body))
    assert.equal(response.status, 204)
    assert.deepEqual(feedback.pop(), {
      id: event,
      kind,
      providerMessageId: 'provider-id',
      key: message.key,
      ...(event === 'message.created' ? { acceptedAt: eventTime } : {}),
    })
  }
})

test('verify webhook signatures and timestamps before parsing the message', async () => {
  const webhook = createLettermintWebhook({ secret, now: () => now, recordFeedback: () => assert.fail('unsigned event') })
  const body = JSON.stringify(rawEvent)
  const validSignature = webhookRequest(body).headers.get('x-lettermint-signature')!

  const invalidRequests = [
    new Request('https://forums.example.org/api/webhooks/lettermint', { method: 'POST', body }),
    webhookRequest(body, { signature: `t=${currentTimestamp},v1=short` }),
    webhookRequest(body, { delivery: '0' }),
    webhookRequest(body, { timestamp: String(Number(currentTimestamp) - 301) }),
    webhookRequest(body, { timestamp: String(Number(currentTimestamp) + 301) }),
    webhookRequest(body + ' ', { signature: validSignature }),
  ]
  for (const request of invalidRequests) {
    assert.equal((await webhook(request)).status, 401)
  }
  assert.equal((await webhook(webhookRequest('{invalid JSON'))).status, 400)
})

test('ignore test, sandbox, and unrelated webhooks and validate live event envelopes', async () => {
  const feedback: ForumEmailFeedback[] = []
  const webhook = createLettermintWebhook({ secret, now: () => now, recordFeedback: (event) => { feedback.push(event); } })
  for (const event of [
    { event: 'webhook.test' },
    { ...rawEvent, test: true },
    { ...rawEvent, sandbox: true },
    { ...rawEvent, event: 'message.opened' },
  ]) {
    assert.equal((await webhook(webhookRequest(JSON.stringify(event)))).status, 204)
  }
  for (const event of [
    null,
    {},
    { ...rawEvent, id: '' },
    { ...rawEvent, data: {} },
    { ...rawEvent, data: null },
  ]) {
    assert.equal((await webhook(webhookRequest(JSON.stringify(event)))).status, 400)
  }
  assert.deepEqual(feedback, [])

  const legacyEvent = { ...rawEvent, timestamp: 'unavailable', data: { message_id: 'provider-id' } }
  assert.equal((await webhook(webhookRequest(JSON.stringify(legacyEvent)))).status, 204)
  assert.deepEqual(feedback, [{ id: rawEvent.id, kind: 'accepted', providerMessageId: 'provider-id' }])
})

test('use native fetch by default and refuse a digest without both unsubscribe headers', async t => {
  const nativeFetch = t.mock.method(globalThis, 'fetch', async () => Response.json(
    { message_id: 'provider-id', status: 'pending' },
    { status: 202 },
  ))
  const sender = createLettermintSender(senderOptions)

  assert.deepEqual(await sender.send({ ...message, oneClickUnsubscribeUrl: undefined }), { status: 'rejected' })
  assert.deepEqual(await sender.send({ ...message, listId: undefined }), { status: 'rejected' })
  assert.equal(nativeFetch.mock.callCount(), 0)
  assert.deepEqual(await sender.send(message), { status: 'accepted', providerMessageId: 'provider-id' })
  assert.equal(nativeFetch.mock.callCount(), 1)
})

test('the webhook accepts only POST and defaults to the wall clock', async () => {
  const webhook = createLettermintWebhook({ secret, recordFeedback: () => assert.fail('expected a preview') })
  const response = await webhook(new Request('https://forums.example.org/api/webhooks/lettermint'))
  assert.equal(response.status, 405)
  assert.equal(response.headers.get('allow'), 'POST')

  const timestamp = String(Math.floor(Date.now() / 1_000))
  const preview = webhookRequest(JSON.stringify({ event: 'webhook.test' }), { timestamp })
  assert.equal((await webhook(preview)).status, 204)
})

test('let the dedicated manual route supply its own HTTPS one-click headers', async () => {
  const sender = createLettermintSender({
    ...senderOptions,
    useHostedUnsubscribe: true,
    fetch: async (input, init) => {
      const payload = await new Request(input, init).json() as Record<string, unknown>
      assert.equal(payload.headers, undefined)
      assert.match(String(payload.text), /http:\/\/127\.0\.0\.1/)
      return Response.json({ message_id: 'manual-digest', status: 'pending' }, { status: 202 })
    },
  })
  assert.deepEqual(await sender.send({
    ...message,
    oneClickUnsubscribeUrl: 'http://127.0.0.1:5173/api/email/forum/one-click?token=opaque-token',
    text: 'Unsubscribe at http://127.0.0.1:5173/email/rejoin',
  }), { status: 'accepted', providerMessageId: 'manual-digest' })
})

test('accept a matching signature among multiple candidates and preserve the event date', async () => {
  const occurredAt = '2026-12-21T12:00:00.000000Z'
  const body = JSON.stringify({ ...rawEvent, timestamp: occurredAt })
  const matching = webhookRequest(body).headers.get('x-lettermint-signature')!.split(',')[1]
  const staleSignature = 'v1=' + '0'.repeat(64)
  const feedback: ForumEmailFeedback[] = []
  const webhook = createLettermintWebhook({ secret, now: () => now, recordFeedback: (event) => { feedback.push(event) } })
  const signature = `t=${currentTimestamp},${staleSignature},${matching}`
  assert.equal((await webhook(webhookRequest(body, { signature }))).status, 204)
  assert.equal(feedback[0].acceptedAt, '2026-12-21T12:00:00.000Z')
  assert.equal((await webhook(webhookRequest(body, { signature: `t=${currentTimestamp},${staleSignature}` }))).status, 401)
})
