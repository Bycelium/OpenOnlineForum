import type { IncomingMessage } from 'node:http'
import { isIP } from 'node:net'

const signupWindowMs = 10 * 60_000
const requestsPerClient = 20
const maxTrackedClients = 4096

export function createEmailSignupLimit() {
  const clients = new Map<string, number>()
  let window = -1

  return (request: IncomingMessage) => {
    const current = Math.floor(Date.now() / signupWindowMs)
    if (window !== current) {
      clients.clear()
      window = current
    }

    // Caddy replaces this header and is the only published entry point for the app container.
    const forwarded = request.headers['x-forum-client-ip']
    const client = typeof forwarded === 'string' && isIP(forwarded) ? forwarded : (request.socket.remoteAddress ?? '')
    const count = clients.get(client)
    if (count === requestsPerClient || (count === undefined && clients.size === maxTrackedClients)) return false
    clients.set(client, (count ?? 0) + 1)
    return true
  }
}
