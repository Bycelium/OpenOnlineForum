import { parseEnv } from 'node:util'
import { normalizeDeliveryEmail } from '../../../domain/delivery_email.ts'

const controlCharacter = /[\u0000-\u001f\u007f]/
const routeSlug = /^[a-z0-9_-]+$/i
const namedMailbox = /^(?:"[^"<>]+"|[^",<>:;@]+) +<([^<>]+)>$/

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]
  if (!value?.trim() || controlCharacter.test(value)) {
    throw new Error(`Set ${name} to a nonempty single-line value.`)
  }
  return value
}

function credential(env: NodeJS.ProcessEnv, name: string): string {
  const value = required(env, name)
  if (!/^[!-~]+$/.test(value)) {
    throw new Error(`Set ${name} to a credential without spaces.`)
  }
  return value
}

function readMailConfig(env: NodeJS.ProcessEnv) {
  const from = required(env, 'MAIL_FROM').trim()
  const address = namedMailbox.exec(from)?.[1] ?? from
  if (address !== address.trim() || !normalizeDeliveryEmail(address)) {
    throw new Error('Set MAIL_FROM to a single valid sender mailbox with an optional display name.')
  }
  const replyTo = normalizeDeliveryEmail(required(env, 'MAIL_REPLY_TO'))
  if (!replyTo) throw new Error('Set MAIL_REPLY_TO to a valid reply address.')

  const token = credential(env, 'LETTERMINT_TOKEN')
  const broadcastRoute = required(env, 'LETTERMINT_BROADCAST_ROUTE')
  const transactionalRoute = required(env, 'LETTERMINT_TRANSACTIONAL_ROUTE')
  if (!routeSlug.test(broadcastRoute) || !routeSlug.test(transactionalRoute)) {
    throw new Error('Set LETTERMINT_BROADCAST_ROUTE and LETTERMINT_TRANSACTIONAL_ROUTE to valid route slugs.')
  }
  if (broadcastRoute.toLowerCase() === transactionalRoute.toLowerCase()) {
    throw new Error('Choose separate broadcast and transactional routes.')
  }

  const postalAddress = required(env, 'MAIL_POSTAL_ADDRESS').trim()
  return { from, replyTo, token, broadcastRoute, transactionalRoute, postalAddress }
}

export function parseLocalMailConfig(input: string) {
  const env = parseEnv(input)
  if (env.LETTERMINT_WEBHOOK_SECRET !== undefined) {
    throw new Error('Remove LETTERMINT_WEBHOOK_SECRET from the local mail configuration.')
  }
  if (!env.LETTERMINT_TOKEN?.trim()) return undefined
  return readMailConfig(env)
}

export function readHostedMailConfig(env: NodeJS.ProcessEnv) {
  if (env.MAIL_TEST_RECIPIENT !== undefined) {
    throw new Error('Remove MAIL_TEST_RECIPIENT from the hosted configuration.')
  }
  return { ...readMailConfig(env), webhookSecret: credential(env, 'LETTERMINT_WEBHOOK_SECRET') }
}
