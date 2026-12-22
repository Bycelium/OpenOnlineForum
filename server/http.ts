import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Account } from '../src/domain/account.ts'
import type { CreateForumResult } from '../src/use_cases/create_forum/create_forum.ts'
import type { Result } from '../src/use_cases/result.ts'

export class RequestError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export function readCookie(request: IncomingMessage, name: string): string | undefined {
  return request.headers.cookie
    ?.split(';')
    .map(cookie => cookie.trim())
    .find(cookie => cookie.startsWith(`${name}=`))
    ?.slice(name.length + 1)
}

export async function readFormBody(request: IncomingMessage, expectedMediaType: string, invalidTypeMessage: string) {
  const mediaType = request.headers['content-type']?.split(';')[0].trim().toLowerCase()
  if (mediaType !== expectedMediaType) {
    request.resume()
    throw new RequestError(415, invalidTypeMessage)
  }
  return (await readRequestBody(request)).toString('utf8')
}

export async function readRequestBody(request: IncomingMessage) {
  const chunks: Buffer[] = []
  let bytes = 0
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length
    if (bytes > 64 * 1_024) {
      request.resume()
      throw new RequestError(413, 'The form details are too large.')
    }
    chunks.push(chunk)
  }
  return Buffer.concat(chunks)
}

export async function readJsonObject(request: IncomingMessage): Promise<Record<string, unknown>> {
  const body = await readFormBody(request, 'application/json', 'Send the form details as JSON.')
  let value: unknown
  try {
    value = JSON.parse(body)
  } catch {
    throw new RequestError(400, 'The form details contain invalid JSON.')
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new RequestError(400, 'Enter the required form details.')
  }
  return value as Record<string, unknown>
}

export function readString(input: Record<string, unknown>, key: string): string {
  const value = input[key]
  if (typeof value !== 'string') throw new RequestError(400, 'Enter the required form details.')
  return value
}

export function readOptionalString(input: Record<string, unknown>, key: string): string | undefined {
  return input[key] === undefined ? undefined : readString(input, key)
}

export function assertExpectedAccount(account: Account | null, input: Record<string, unknown>, requirement: 'optional' | 'required' = 'optional') {
  if (!account) return
  const expectedDid = requirement === 'required' ? readString(input, 'expectedDid') : readOptionalString(input, 'expectedDid')
  if (expectedDid !== undefined && account.did !== expectedDid) {
    throw new RequestError(409, 'The signed-in account changed. Switch back to your original account in another tab, then try again.')
  }
}

export function redirect(response: ServerResponse, location: string) {
  response.writeHead(303, { Location: location, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
  response.end()
}

export function sendCreation(response: ServerResponse, result: Result<unknown> | CreateForumResult) {
  if (!result.ok && result.error === 'name_taken') return sendJson(response, 409, { message: result.message, forum: result.forum })
  sendResult(response, result, 201)
}

const errorStatus = { sign_in_required: 401, not_found: 404, invalid_input: 400, forbidden: 403, conflict: 409 }

export function sendResult(response: ServerResponse, result: Result<unknown>, status = 200) {
  if (result.ok) return sendJson(response, status, result.value)
  return sendJson(response, errorStatus[result.error], { message: result.message })
}

export function sendJson(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  response.end(JSON.stringify(body))
}
