import { constants } from 'node:fs'
import { lstat, open, readdir } from 'node:fs/promises'
import type { IncomingMessage, RequestListener, ServerResponse } from 'node:http'
import { extname, join } from 'node:path'
import { createForumApi, type ForumApiOptions } from '../server/forum_api.ts'
import type { ForumEmailRoutesOptions } from '../server/forum_email_api.ts'
import { readRequestBody, RequestError } from '../server/http.ts'
import { atprotoClientMetadataPath, hostedAtprotoClientMetadata } from '../src/adapters/authentication/atproto/index.ts'
import { forumRejoinPath, forumUnsubscribePath } from '../src/app/forum_email_paths.ts'
import { emailPrivacyPath, safeSignInReturnPath, signInPath } from '../src/app/paths.ts'
import { createEmailSignupLimit } from './email_signup_limit.ts'

const hostedHealthPath = '/api/healthz'
const forumEmailEventsPath = '/api/email/forum/events'
type EmailWebhook = (request: Request) => Promise<Response>

type HostedHandlerOptions =
  Pick<ForumApiOptions, 'origin' | 'atproto' | 'persistence' | 'now'> & {
    lexiconNamespace: string
    assetsDirectory: string
    mail: { emails: ForumEmailRoutesOptions['emails']; webhook: EmailWebhook }
  }

const contentTypes: ReadonlyMap<string, string> = new Map([
  ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.avif', 'image/avif'],
  ['.gif', 'image/gif'],
  ['.ico', 'image/x-icon'],
  ['.jpeg', 'image/jpeg'],
  ['.jpg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.svg', 'image/svg+xml'],
  ['.webp', 'image/webp'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
])

interface Asset {
  bytes: Buffer
  type: string
  cache: string
}

async function readRegularFile(path: string): Promise<Buffer> {
  await using file = await open(path, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK)
  if (!(await file.stat()).isFile()) throw new Error('Expected a regular build file.')
  return file.readFile()
}

async function loadAssets(directory: string) {
  const assets = new Map<string, Asset>()
  async function loadDirectory(path: string, url: string) {
    for (const entry of await readdir(path, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue
      const childPath = join(path, entry.name)
      const assetUrl = `${url}/${entry.name}`
      if (entry.isDirectory()) {
        await loadDirectory(childPath, assetUrl)
        continue
      }
      const type = contentTypes.get(extname(entry.name))
      if (!entry.isFile() || !type) continue
      const cache = /-[a-z\d_-]{8,}\.[a-z\d]+$/i.test(entry.name) ? 'public, max-age=31536000, immutable' : 'no-cache'
      assets.set(assetUrl, { bytes: await readRegularFile(childPath), type, cache })
    }
  }
  try {
    const root = join(directory, 'assets')
    if (!(await lstat(root)).isDirectory()) throw new Error('Expected the built assets directory.')
    const index = await readRegularFile(join(directory, 'index.html'))
    await loadDirectory(root, '/assets')
    if (!index.length || !assets.size) throw new Error('The build is empty.')
    return { index, assets }
  } catch {
    throw new Error('Could not load the hosted frontend build. Build the app before starting the hosted server.')
  }
}

function requestPath(target: string | undefined) {
  const [path] = (target ?? '').split('?', 1)
  if (!path.startsWith('/') || /%2f/i.test(path)) return null
  try {
    const decoded = decodeURIComponent(path)
    if (decoded.startsWith('//') || /[\\#\x00-\x1f\x7f]/.test(decoded) ||
      decoded.split('/').some(segment => segment === '.' || segment === '..')) return null
    return { path, decoded }
  } catch {
    return null
  }
}

function send(
  request: IncomingMessage,
  response: ServerResponse,
  status: number,
  body: string | Buffer,
  type = 'text/plain; charset=utf-8',
  cache = 'no-store',
) {
  response.writeHead(status, {
    'Content-Type': type,
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': cache,
  })
  response.end(request.method === 'HEAD' ? undefined : body)
}

function onlyReadMethods(request: IncomingMessage, response: ServerResponse): boolean {
  if (request.method === 'GET' || request.method === 'HEAD') return true
  response.setHeader('Allow', 'GET, HEAD')
  send(request, response, 405, 'Method not allowed')
  return false
}

function receiveEmailEvent(request: IncomingMessage, response: ServerResponse, url: URL, webhook: EmailWebhook) {
  if (request.method !== 'POST') {
    request.resume()
    response.setHeader('Allow', 'POST')
    return send(request, response, 405, 'Method not allowed')
  }

  async function receive() {
    const body = await readRequestBody(request)
    const headers = new Headers()
    for (const name of ['x-lettermint-signature', 'x-lettermint-delivery']) {
      const value = request.headers[name]
      if (typeof value === 'string') headers.set(name, value)
    }
    const result = await webhook(new Request(url, { method: 'POST', headers, body }))
    response.writeHead(result.status, { 'Cache-Control': 'no-store' })
    response.end()
  }

  void receive().catch(error => {
    if (response.destroyed) return
    if (error instanceof RequestError) send(request, response, error.status, error.message)
    else send(request, response, 500, 'The email event could not be processed.')
  })
}

export async function createHostedHandler({ assetsDirectory, mail, lexiconNamespace, ...api }: HostedHandlerOptions): Promise<RequestListener> {
  const metadata = JSON.stringify(hostedAtprotoClientMetadata(api.origin, lexiconNamespace))
  const site = new URL(api.origin)
  const { index, assets } = await loadAssets(assetsDirectory)
  const forumApi = createForumApi({ ...api, mail: { emails: mail.emails, allowSignup: createEmailSignupLimit() } })
  const webhookUrl = new URL(forumEmailEventsPath, api.origin)

  return (request, response) => {
    response.setHeader('X-Content-Type-Options', 'nosniff')
    response.setHeader('Referrer-Policy', 'no-referrer')
    response.setHeader('Content-Security-Policy', "default-src 'self'; connect-src 'self' https://public.api.bsky.app; img-src 'self' data: https://cdn.bsky.app; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'")
    response.setHeader('Strict-Transport-Security', 'max-age=31536000')

    const target = requestPath(request.url)
    if (!target) return send(request, response, 400, 'Invalid request path')
    if (target.path === hostedHealthPath) {
      if (onlyReadMethods(request, response)) send(request, response, 200, '{"ok":true}', 'application/json')
      return
    }
    if (request.headers.host?.toLowerCase() !== site.host) {
      return send(request, response, 421, 'Unexpected request host')
    }
    if (target.path === forumEmailEventsPath) return receiveEmailEvent(request, response, webhookUrl, mail.webhook)
    const notFound = () => send(request, response, 404, 'Not found')
    if (target.path === '/api' || target.path.startsWith('/api/')) return forumApi(request, response, notFound)
    if (!onlyReadMethods(request, response)) return
    if (target.path === atprotoClientMetadataPath) {
      return send(request, response, 200, metadata, 'application/json', 'no-cache')
    }
    const asset = assets.get(target.decoded)
    if (asset) return send(request, response, 200, asset.bytes, asset.type, asset.cache)
    if (target.path === forumUnsubscribePath || target.path === forumRejoinPath) {
      return send(request, response, 200, index, 'text/html; charset=utf-8')
    }
    if (target.path === '/' || target.path === signInPath || target.path === emailPrivacyPath || safeSignInReturnPath(target.path) !== '/') {
      return send(request, response, 200, index, 'text/html; charset=utf-8', 'no-cache')
    }
    return notFound()
  }
}
