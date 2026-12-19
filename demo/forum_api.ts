import { randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Connect } from 'vite'
import { createInMemoryForumRepository } from '../src/adapters/in_memory_forum_repository.ts'
import { parseForumPath, parseProposalPath } from '../src/app/paths.ts'
import type { Identity } from '../src/domain/identity.ts'
import { createForum } from '../src/use_cases/create_forum/create_forum.ts'
import { proposeSession } from '../src/use_cases/propose_session/propose_session.ts'
import { readProposal } from '../src/use_cases/read_proposal/read_proposal.ts'
import type { Result } from '../src/use_cases/result.ts'

const alice: Identity = { did: 'did:plc:alice', handle: 'alice.example.org' }
const sessionCookie = 'open_online_forum_session'
const proposalsSuffix = '/proposals'
const errorStatus = { sign_in_required: 401, not_found: 404, invalid_input: 400 }

export function createForumApi(): Connect.NextHandleFunction {
  const repository = createInMemoryForumRepository()
  const sessions = new Set<string>()

  async function respond(request: IncomingMessage, response: ServerResponse, path: string) {
    const token = request.headers.cookie
      ?.split(';')
      .map(cookie => cookie.trim())
      .find(cookie => cookie.startsWith(`${sessionCookie}=`))
      ?.slice(sessionCookie.length + 1)
    const identity = token && sessions.has(token) ? alice : null

    if (request.method === 'GET') {
      if (path === '/session') return sendJson(response, 200, identity)

      const proposal = parseProposalPath(path)
      if (proposal) {
        const page = await readProposal(repository, proposal.forumId, proposal.proposalId)
        return page
          ? sendJson(response, 200, page)
          : sendJson(response, 404, { message: 'This proposal could not be opened.' })
      }

      const forumId = parseForumPath(path)
      if (forumId) {
        const forum = await repository.findForum(forumId)
        return forum
          ? sendJson(response, 200, forum)
          : sendJson(response, 404, { message: 'The requested forum could not be opened.' })
      }
    }

    if (request.method === 'POST') {
      if (path === '/sign-in') {
        request.resume()
        if (!identity) {
          const session = randomUUID()
          sessions.add(session)
          response.setHeader('Set-Cookie', `${sessionCookie}=${session}; Path=/api; HttpOnly; SameSite=Strict`)
        }
        return sendJson(response, 200, alice)
      }

      if (path === '/forums') {
        const input = await readJsonObject(request)
        return sendCreation(response, await createForum(repository, identity, {
          name: readString(input, 'name'),
          description: readOptionalString(input, 'description'),
        }))
      }

      const forumId = path.endsWith(proposalsSuffix)
        ? parseForumPath(path.slice(0, -proposalsSuffix.length))
        : null
      if (forumId) {
        const input = await readJsonObject(request)
        return sendCreation(response, await proposeSession(repository, identity, forumId, {
          title: readString(input, 'title'),
          abstract: readString(input, 'abstract'),
          format: readString(input, 'format'),
          speakerCredits: readOptionalString(input, 'speakerCredits'),
        }))
      }
    }

    sendJson(response, 404, { message: 'The requested page could not be opened.' })
  }

  return (request, response, next) => {
    const pathname = request.url?.split('?')[0] ?? ''
    if (pathname !== '/api' && !pathname.startsWith('/api/')) return next()

    void respond(request, response, pathname.slice('/api'.length)).catch(error => {
      if (response.destroyed) return
      if (error instanceof RequestError) {
        sendJson(response, error.status, { message: error.message })
      } else {
        console.error(error)
        sendJson(response, 500, { message: 'The request could not be completed. Try again.' })
      }
    })
  }
}

class RequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

async function readJsonObject(request: IncomingMessage): Promise<Record<string, unknown>> {
  const mediaType = request.headers['content-type']?.split(';')[0].trim().toLowerCase()
  if (mediaType !== 'application/json') {
    request.resume()
    throw new RequestError(415, 'Send the form details as JSON.')
  }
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

  let value: unknown
  try {
    value = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new RequestError(400, 'The form details contain invalid JSON.')
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new RequestError(400, 'Enter the required form details.')
  }
  return value as Record<string, unknown>
}

function readString(input: Record<string, unknown>, key: string): string {
  const value = input[key]
  if (typeof value !== 'string') throw new RequestError(400, 'Enter the required form details.')
  return value
}

function readOptionalString(input: Record<string, unknown>, key: string): string | undefined {
  return input[key] === undefined ? undefined : readString(input, key)
}

function sendCreation(response: ServerResponse, result: Result<unknown>) {
  if (result.ok) return sendJson(response, 201, result.value)
  sendJson(response, errorStatus[result.error], { message: result.message })
}

function sendJson(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  response.end(JSON.stringify(body))
}
