import type { ForumEmailMessage, ForumEmailOutcome, ForumEmailSender } from '../../../ports/forum_email_delivery.ts'

const sendUrl = 'https://api.lettermint.co/v1/send'
const requestTimeoutMs = 30_000
const quotaMessage = /\b(?:monthly email limit|overage spend(?:ing)? limit)\b/i
const diagnosticCodes = [
  'UNAUTHORIZED', 'FORBIDDEN', 'FEATURE_NOT_AVAILABLE', 'VALIDATION_ERROR', 'IDEMPOTENCY_CONFLICT', 'RATE_LIMIT_EXCEEDED',
]
const diagnosticFields = ['route', 'from', 'sender', 'domain', 'to', 'reply_to', 'subject', 'text', 'html']
const statusAdvice: Readonly<Partial<Record<number, string>>> = {
  401: 'Check LETTERMINT_TOKEN in .env. Use an active Project API token from the intended Live project.',
  403: 'Check project permissions, team verification, and the verified sender domain for MAIL_FROM.',
  408: 'Lettermint timed out before confirming delivery. Check the delivery history before retrying.',
  409: 'Lettermint is still processing this message. Check the delivery history before retrying.',
  429: 'Lettermint applied a rate limit. Wait before retrying.',
}

interface LettermintSenderOptions {
  token: string
  broadcastRoute: string
  transactionalRoute: string
  useHostedUnsubscribe?: boolean
  fetch?: typeof fetch
  onDiagnostic?: (message: string) => void
}

interface LettermintResponse {
  message_id?: unknown
  status?: unknown
  sandbox?: unknown
  message?: unknown
  errors?: unknown
  error?: {
    code?: unknown
    message?: unknown
    errors?: unknown
    details?: {
      reason?: unknown
      outcome_unknown?: unknown
      errors?: unknown
    }
  }
}

function providerOutcome(response: Response, body: LettermintResponse | null): ForumEmailOutcome {
  const error = body?.error
  const details = error?.details

  if (details?.outcome_unknown === true) return { status: 'held' }
  if (response.status === 202) {
    if (body?.sandbox === true) return { status: 'rejected' }
    if (body?.status === 'pending' && typeof body.message_id === 'string' && body.message_id.length > 0) {
      return { status: 'accepted', providerMessageId: body.message_id }
    }
    return { status: 'unknown' }
  }
  if (response.status === 409) {
    if (details?.reason === 'concurrent_idempotent_requests' && details.outcome_unknown === false) {
      return { status: 'unknown' }
    }
    return { status: 'held' }
  }
  if (response.status === 422 && error?.code === 'VALIDATION_ERROR' &&
    typeof error.message === 'string' && quotaMessage.test(error.message)) {
    return { status: 'quota' }
  }
  if (response.status === 429) return { status: 'temporary' }
  if (response.ok || response.status === 408 || response.status >= 500) return { status: 'unknown' }
  return { status: 'rejected' }
}

function fieldNames(map: unknown): string[] {
  if (map === null || typeof map !== 'object') return []
  return Object.keys(map).map(key => key.split(/[.[]/, 1)[0])
}

function validationAdvice(fields: readonly string[], body: LettermintResponse | null, kind: ForumEmailMessage['kind']): string {
  const message = [body?.error?.message, body?.message].find((value): value is string => typeof value === 'string') ?? ''
  if (/\b(?:not a verified team member|unverified teams)\b/i.test(message)) {
    return 'Request team verification in Lettermint under Getting started → Request verification, or use a verified team mailbox or a Lettermint test address.'
  }

  const advice: string[] = []
  if (fields.includes('route') || /\broute\b/i.test(message)) {
    const setting = kind === 'digest' ? 'LETTERMINT_BROADCAST_ROUTE' : 'LETTERMINT_TRANSACTIONAL_ROUTE'
    advice.push(`Copy the route slug from the token’s project into ${setting} in .env.`)
  }
  if (fields.some(field => field === 'from' || field === 'sender' || field === 'domain') ||
      /\b(?:sender|from address|domain)\b/i.test(message)) {
    advice.push('Check MAIL_FROM and verify its sender domain in the token’s project.')
  }
  if (fields.includes('to')) advice.push('Check the recipient address.')
  if (fields.includes('reply_to')) advice.push('Check MAIL_REPLY_TO in .env.')
  return advice.join(' ') || 'Review the validation failure in your Lettermint project and check the local sender and route settings.'
}

function providerDiagnostic(
  status: number, body: LettermintResponse | null, outcome: ForumEmailOutcome, kind: ForumEmailMessage['kind'],
): string {
  const error = body?.error
  const code = diagnosticCodes.find(code => code === error?.code)
  const names = [body?.errors, error?.errors, error?.details, error?.details?.errors].flatMap(fieldNames)
  const fields = diagnosticFields.filter(field => names.includes(field))
  const summary = [`HTTP ${status}`, code, fields.length ? `fields ${fields.join(', ')}` : undefined].filter(Boolean).join(' · ')

  let advice: string
  if (outcome.status === 'held') {
    advice = 'Check the Lettermint delivery history before attempting a new delivery.'
  } else if (status === 202 && body?.sandbox === true) {
    advice = 'The sandbox simulated this send. Preview it in the Lettermint dashboard. Use a Live project token to deliver to your inbox.'
  } else if (status === 403 && code === 'FEATURE_NOT_AVAILABLE') {
    advice = 'Check whether the requested feature is enabled in the project’s sandbox or use the intended Live project.'
  } else if (outcome.status === 'quota') {
    advice = 'Check the project’s monthly quota or team overage spending limit before retrying.'
  } else if (status === 422) {
    advice = validationAdvice(fields, body, kind)
  } else {
    advice = statusAdvice[status] ?? (outcome.status === 'unknown'
      ? 'Delivery is unconfirmed. Check the Lettermint delivery history before retrying.'
      : 'Review the rejection in your Lettermint project and check the local sender and route settings.')
  }
  return `${summary}. ${advice}`
}

function reportDiagnostic(callback: LettermintSenderOptions['onDiagnostic'], describe: () => string): void {
  if (!callback) return
  try {
    callback(describe())
  } catch {
    // Reporters cannot change the outcome of the handoff.
  }
}

function broadcastHeaders(message: ForumEmailMessage) {
  return {
    'List-Unsubscribe': `<${message.oneClickUnsubscribeUrl}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    'List-ID': message.listId,
  }
}

export function createLettermintSender(options: LettermintSenderOptions): ForumEmailSender {
  const send = options.fetch ?? fetch
  return {
    async send(message) {
      const broadcast = message.kind === 'digest'
      const includeAppUnsubscribe = broadcast && !options.useHostedUnsubscribe
      if (includeAppUnsubscribe && (!message.oneClickUnsubscribeUrl || !message.listId)) return { status: 'rejected' }
      const body = JSON.stringify({
        from: message.from,
        to: [message.to],
        reply_to: [message.replyTo],
        subject: message.subject,
        text: message.text,
        html: message.html,
        route: broadcast ? options.broadcastRoute : options.transactionalRoute,
        metadata: { oof_delivery_id: message.key },
        settings: { track_opens: false, track_clicks: false },
        headers: includeAppUnsubscribe ? broadcastHeaders(message) : undefined,
      })
      try {
        const response = await send(sendUrl, {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(requestTimeoutMs),
          headers: {
            'content-type': 'application/json',
            'x-lettermint-token': options.token,
            'idempotency-key': message.key,
          },
          body,
        })
        const result = await response.json().catch(() => null) as LettermintResponse | null
        const outcome = providerOutcome(response, result)
        if (outcome.status !== 'accepted') {
          reportDiagnostic(options.onDiagnostic, () => providerDiagnostic(response.status, result, outcome, message.kind))
        }
        return outcome
      } catch (error) {
        reportDiagnostic(options.onDiagnostic, () => error instanceof Error && error.name === 'TimeoutError'
          ? 'The connection to Lettermint timed out. Check your connection and delivery history before retrying.'
          : 'The connection to Lettermint failed. Check your connection and delivery history before retrying.')
        return { status: 'unknown' }
      }
    },
  }
}
