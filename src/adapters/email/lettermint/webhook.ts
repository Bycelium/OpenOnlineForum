import { createHmac, timingSafeEqual } from 'node:crypto'
import type { ForumEmailFeedback } from '../../../ports/forum_email_delivery.ts'

const toleranceMs = 5 * 60_000
const feedbackKinds = new Map<string, ForumEmailFeedback['kind']>([
  ['message.created', 'accepted'],
  ['message.sent', 'accepted'],
  ['message.delivered', 'accepted'],
  ['message.soft_bounced', 'accepted'],
  ['message.hard_bounced', 'hard_bounce'],
  ['message.spam_complaint', 'complaint'],
])

interface LettermintWebhookOptions {
  secret: string
  recordFeedback(feedback: ForumEmailFeedback): void
  now?: () => number
}

interface LettermintEvent {
  id?: unknown
  event?: unknown
  timestamp?: unknown
  test?: unknown
  sandbox?: unknown
  data?: {
    message_id?: unknown
    metadata?: { oof_delivery_id?: unknown }
  }
}

function acceptanceTime(event: LettermintEvent): string | undefined {
  if (event.event !== 'message.created' || typeof event.timestamp !== 'string') return
  const time = Date.parse(event.timestamp)
  if (Number.isFinite(time)) return new Date(time).toISOString()
}

export function createLettermintWebhook({ secret, recordFeedback, now = Date.now }: LettermintWebhookOptions) {
  return async (request: Request): Promise<Response> => {
    if (request.method !== 'POST') return new Response(null, { status: 405, headers: { Allow: 'POST' } })

    const signature = request.headers.get('x-lettermint-signature') ?? ''
    const delivery = request.headers.get('x-lettermint-delivery')
    const match = /^t=(\d+)((?:,\s*v1=[a-f\d]{64})+)$/i.exec(signature)
    if (!match || match[1] !== delivery || Math.abs(now() - Number(delivery) * 1_000) > toleranceMs) {
      return new Response(null, { status: 401 })
    }

    const raw = new Uint8Array(await request.arrayBuffer())
    const expected = createHmac('sha256', secret).update(`${delivery}.`).update(raw).digest()
    const candidates = match[2].split(',').slice(1)
    const verified = candidates.some(candidate =>
      timingSafeEqual(expected, Buffer.from(candidate.trim().slice(3), 'hex')),
    )
    if (!verified) return new Response(null, { status: 401 })

    let payload: LettermintEvent | null
    try {
      payload = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(raw)) as LettermintEvent | null
    } catch {
      return new Response(null, { status: 400 })
    }

    if (typeof payload?.event !== 'string') return new Response(null, { status: 400 })
    if (payload.test === true || payload.sandbox === true) return new Response(null, { status: 204 })
    const kind = feedbackKinds.get(payload.event)
    if (!kind) return new Response(null, { status: 204 })

    const providerMessageId = payload.data?.message_id
    if (typeof payload.id !== 'string' || !payload.id || typeof providerMessageId !== 'string' || !providerMessageId) {
      return new Response(null, { status: 400 })
    }

    const key = payload.data?.metadata?.oof_delivery_id
    const acceptedAt = acceptanceTime(payload)
    recordFeedback({
      id: payload.id,
      kind,
      providerMessageId,
      ...(typeof key === 'string' && key ? { key } : {}),
      ...(acceptedAt ? { acceptedAt } : {}),
    })
    return new Response(null, { status: 204 })
  }
}
