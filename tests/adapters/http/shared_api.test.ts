import assert from 'node:assert/strict'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import { test } from 'node:test'
import { createForumApi } from '../../../server/forum_api.ts'
import type { AtprotoAuthentication } from '../../../src/adapters/authentication/atproto/index.ts'
import { createInMemoryPersistence } from '../../../src/adapters/persistence/in_memory/index.ts'

const origin = 'https://forums.example.org'
const aliceAccount = { did: 'did:web:alice.pilot.example.org', handle: 'alice.pilot.example.org' }

function givenForumApi() {
  let now = Date.parse('2026-12-20T00:00:00Z')
  let starts = 0
  const atproto: AtprotoAuthentication = {
    async begin(handle) {
      assert.equal(handle, aliceAccount.handle)
      const callbackState = `state-${++starts}`
      return {
        authorizationUrl: new URL(`https://login.example.org/authorize?state=${callbackState}`),
        callbackState,
        async complete() { return aliceAccount },
      }
    },
  }
  const persistence = createInMemoryPersistence()
  const api = createForumApi({
    origin, atproto, persistence, sessionNow: () => now,
  })
  return { api, advance(hours: number) { now += hours * 60 * 60_000 } }
}

type RequestOptions = {
  method?: string
  body?: unknown
  headers?: Record<string, string>
}

function browser(api: ReturnType<typeof createForumApi>) {
  const cookies = new Map<string, string>()
  function request(url: string, { method = 'GET', body, headers = {} }: RequestOptions = {}) {
    const req = Readable.from(body === undefined ? [] : [Buffer.from(JSON.stringify(body))])
    Object.assign(req, { method, url, headers: {
      host: new URL(origin).host,
      ...(method === 'POST' ? { origin } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      cookie: [...cookies.values()].join('; '),
      ...headers,
    } })
    return new Promise<{ status: number; headers: Map<string, string>; cookies: string[]; body: unknown }>(resolve => {
      const responseHeaders = new Map<string, string>()
      let status = 0
      const received: string[] = []
      const response = {
        appendHeader(name: string, value: string) { this.setHeader(name, value) },
        setHeader(name: string, value: string) {
          responseHeaders.set(name.toLowerCase(), value)
          if (name.toLowerCase() !== 'set-cookie') return
          received.push(value)
          const [pair] = value.split(';')
          const key = pair.split('=')[0]
          if (value.includes('Max-Age=0')) cookies.delete(key)
          else cookies.set(key, pair)
        },
        writeHead(code: number, values: Record<string, string>) {
          status = code
          for (const [name, value] of Object.entries(values)) this.setHeader(name, value)
        },
        end(value?: string) {
          resolve({ status, body: value && JSON.parse(value), headers: responseHeaders, cookies: received })
        },
      }
      api(req as IncomingMessage, response as unknown as ServerResponse, () => {
        response.writeHead(404, {})
        response.end()
      })
    })
  }
  async function start(handle: string, returnTo = '/create-forum') {
    const response = await request('/api/auth/start', { method: 'POST', body: { handle, returnTo } })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    const { authorizationUrl } = response.body as { authorizationUrl: string }
    const { search } = new URL(authorizationUrl)
    return `/api/auth/callback${search}&code=approved`
  }
  return { request, start }
}

test('hosted routes allow public reads and signed-in writes and disable demo endpoints', async () => {
  const { api } = givenForumApi()
  const visitor = browser(api)
  const alice = browser(api)
  const create = { method: 'POST', body: { name: 'Methods Exchange' } }
  const publish = {
    method: 'POST',
    body: {
      title: 'Study methods', abstract: 'Method details.', estimatedDurationMinutes: 15,
      presentationLanguage: '  English and français  ', format: 'talk',
    },
  }

  assert.deepEqual((await visitor.request('/api/forums')).body, [])
  assert.equal((await visitor.request('/api/forums', create)).status, 401)
  assert.equal((await visitor.request('/api/sign-in', { method: 'POST', body: { account: 'alice' } })).status, 404)
  assert.equal((await visitor.request('/api/demo/inbox')).status, 404)
  assert.equal((await visitor.request('/api/demo/unsubscribe')).status, 404)

  const callback = await alice.start(aliceAccount.handle)
  const verified = await alice.request(callback)
  assert.equal(verified.status, 303)
  assert.equal(verified.headers.get('location'), '/create-forum')
  assert.ok(verified.cookies[0].includes('Secure'))
  assert.ok(verified.cookies[0].includes('HttpOnly'))
  assert.ok(verified.cookies[0].includes('Max-Age=43200'))

  const created = await alice.request('/api/forums', create)
  assert.equal(created.status, 201)
  const forum = created.body as { id: string; createdBy: unknown }
  assert.deepEqual(forum.createdBy, aliceAccount)
  const sessionsPath = `/api/forums/${forum.id}/sessions`
  const subscriptionPath = `/api/forums/${forum.id}/subscribe`
  assert.equal((await visitor.request(subscriptionPath, { method: 'POST', body: { email: 'test@example.org' } })).status, 404)

  assert.equal((await visitor.request(sessionsPath, publish)).status, 401)
  assert.deepEqual((await visitor.request('/api/forums')).body, [forum])
  for (const estimatedDurationMinutes of [undefined, null, '15', 0, 5.5, 91]) {
    const invalid = await alice.request(sessionsPath, {
      ...publish, body: { ...publish.body, estimatedDurationMinutes },
    })
    assert.equal(invalid.status, 400)
  }
  for (const presentationLanguage of [undefined, null, 5, '  ', 'English\nFrench', 'A'.repeat(61)]) {
    const invalid = await alice.request(sessionsPath, {
      ...publish, body: { ...publish.body, presentationLanguage },
    })
    assert.equal(invalid.status, 400)
  }
  assert.deepEqual((await visitor.request(sessionsPath)).body, [])
  const publication = await alice.request(sessionsPath, publish)
  assert.equal(publication.status, 201)
  const session = publication.body as { id: string; estimatedDurationMinutes: number; presentationLanguage: string }
  assert.equal(session.estimatedDurationMinutes, 15)
  assert.equal(session.presentationLanguage, 'English and français')
  const summaries = (await visitor.request(sessionsPath)).body as Record<string, unknown>[]
  assert.equal(summaries.length, 1)
  assert.ok(!Object.hasOwn(summaries[0], 'estimatedDurationMinutes'))
  assert.ok(!Object.hasOwn(summaries[0], 'presentationLanguage'))
  const detail = await visitor.request(`${sessionsPath}/${session.id}`)
  assert.equal(detail.status, 200)
  assert.deepEqual(detail.body, { forum, session })
})

test('hosted OAuth callbacks expire and bind to their initiating browser', async () => {
  const { api, advance } = givenForumApi()
  const initiatingBrowser = browser(api)
  const otherBrowser = browser(api)
  const callback = await initiatingBrowser.start(aliceAccount.handle, '//other.example.org/login')
  assert.match((await otherBrowser.request(callback)).headers.get('location')!, /^\/sign-in/)
  assert.deepEqual((await otherBrowser.request('/api/session')).body, null)
  advance(1)
  assert.match((await initiatingBrowser.request(callback)).headers.get('location')!, /^\/sign-in/)
  assert.deepEqual((await initiatingBrowser.request('/api/session')).body, null)
  const valid = await initiatingBrowser.start(aliceAccount.handle, '//other.example.org/login')
  assert.equal((await initiatingBrowser.request(valid)).headers.get('location'), '/')
  assert.notEqual((await initiatingBrowser.request(valid)).headers.get('location'), '/')
  assert.deepEqual((await initiatingBrowser.request('/api/session')).body, aliceAccount)
  advance(12)
  assert.deepEqual((await initiatingBrowser.request('/api/session')).body, null)
})

test('hosted actions require their configured origin and bounded request data', async () => {
  const { api } = givenForumApi()
  const signedIn = browser(api)
  await signedIn.request(await signedIn.start(aliceAccount.handle))
  const body = { name: 'Methods Exchange' }
  assert.equal((await signedIn.request('/api/forums', { method: 'POST', body, headers: { origin: 'https://other.example.org' } })).status, 403)
  assert.equal((await signedIn.request('/api/forums', { headers: { host: 'other.example.org' } })).status, 403)
  assert.equal((await signedIn.request('/api/forums', { method: 'PUT', body })).status, 405)
  assert.equal((await signedIn.request('/api/forums?' + 'x'.repeat(10_000))).status, 414)
  assert.equal((await signedIn.request('/api/forums', { method: 'POST', body: { name: 'x'.repeat(70_000) } })).status, 413)
  assert.deepEqual((await signedIn.request('/api/forums')).body, [])
})
