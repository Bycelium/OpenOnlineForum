export interface PdsOptions {
  service: string | URL
  repoDid: string
  password: string
  fetch?: typeof globalThis.fetch
}

interface Session {
  accessJwt: string
  refreshJwt: string
}

type PdsErrorCode = 'RecordNotFound' | 'InvalidSwap' | 'ExpiredToken'

export class PdsError extends Error {
  readonly status: number
  readonly code: PdsErrorCode | undefined

  constructor(method: string, status: number, responseError: unknown) {
    super(`PDS request failed: ${method} (${status}).`)
    this.status = status
    if (status < 500 && (responseError === 'RecordNotFound' || responseError === 'InvalidSwap' || responseError === 'ExpiredToken')) {
      this.code = responseError
    }
  }
}

export function isPdsError(error: unknown, code: PdsErrorCode): boolean {
  return error instanceof PdsError && error.code === code
}

interface RequestOptions {
  query?: Record<string, string>
  body?: object
  token?: string
  method: 'GET' | 'POST'
}

export function createPdsClient({ service, repoDid, password, fetch = globalThis.fetch }: PdsOptions) {
  async function request(method: string, options: RequestOptions): Promise<Record<string, unknown>> {
    const url = new URL(`/xrpc/${method}`, service)
    const headers = new Headers()
    if (options.query) url.search = new URLSearchParams(options.query).toString()
    if (options.token) headers.set('Authorization', `Bearer ${options.token}`)
    if (options.body) headers.set('Content-Type', 'application/json')

    let response: Response
    try {
      response = await fetch(url, {
        method: options.method,
        headers,
        redirect: 'error',
        body: JSON.stringify(options.body),
        signal: AbortSignal.timeout(10_000),
      })
    } catch {
      throw new Error(`PDS request could not be completed: ${method}.`)
    }

    const data: unknown = await response.json().catch(() => null)
    if (!response.ok) throw new PdsError(method, response.status, (data as Record<string, unknown> | null)?.error)
    if (data === null || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error(`Invalid PDS response: ${method}.`)
    }
    return data as Record<string, unknown>
  }

  function readSession(data: Record<string, unknown>): Session {
    const { did, accessJwt, refreshJwt } = data
    const bearerToken = /^[A-Za-z0-9._~+/-]+=*$/
    if (did !== repoDid ||
      typeof accessJwt !== 'string' || !bearerToken.test(accessJwt) ||
      typeof refreshJwt !== 'string' || !bearerToken.test(refreshJwt)) {
      throw new Error('Invalid PDS session for the application repository.')
    }
    return { accessJwt, refreshJwt }
  }

  async function signIn() {
    return readSession(await request('com.atproto.server.createSession', {
      method: 'POST', body: { identifier: repoDid, password },
    }))
  }

  let session: Session | undefined
  let authenticating: Promise<Session> | undefined

  async function refresh(expired: Session): Promise<Session> {
    return readSession(await request('com.atproto.server.refreshSession', {
      method: 'POST', token: expired.refreshJwt,
    }))
  }

  async function getSession(expired?: Session): Promise<Session> {
    if (session && session !== expired) return session
    authenticating ??= (expired ? refresh(expired) : signIn())
      .then(newSession => { session = newSession; return newSession })
      .finally(() => { authenticating = undefined })
    return authenticating
  }

  return {
    get(method: string, query: Record<string, string>) {
      return request(method, { method: 'GET', query })
    },
    async write(method: 'com.atproto.repo.createRecord' | 'com.atproto.repo.applyWrites', body: object) {
      const used = await getSession()
      try {
        return await request(method, { method: 'POST', body, token: used.accessJwt })
      } catch (error) {
        if (!isPdsError(error, 'ExpiredToken')) throw error
      }
      const renewed = await getSession(used)
      return request(method, { method: 'POST', body, token: renewed.accessJwt })
    },
  }
}
