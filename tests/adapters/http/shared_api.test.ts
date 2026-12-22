import assert from 'node:assert/strict'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import { test, type TestContext } from 'node:test'
import { createForumApi as createDemoForumApi } from '../../../demo/forum_api.ts'
import { createForumApi } from '../../../server/forum_api.ts'
import type { AtprotoAuthentication } from '../../../src/adapters/authentication/atproto/index.ts'
import type { ForumEmailMessage } from '../../../src/ports/forum_email_delivery.ts'
import { createForumEmailStore } from '../../../src/adapters/persistence/forum_emails/index.ts'
import { createInMemoryPersistence } from '../../../src/adapters/persistence/in_memory/index.ts'
import { sessionPath } from '../../../src/app/paths.ts'
import { createForumEmails } from '../../../src/use_cases/forum_emails/forum_emails.ts'
import { alice, forumPublicationFixture } from '../../support/forum_publication.ts'

const origin = 'https://forums.example.org'
const identityOnly = { did: 'did:web:charlie.pilot.example.org', handle: 'charlie.pilot.example.org' }
const aliceAccount = { did: 'did:web:alice.pilot.example.org', handle: 'alice.pilot.example.org' }

function givenForumApi(context: TestContext, persistence = createInMemoryPersistence()) {
  let now = Date.parse('2026-12-20T00:00:00Z')
  let starts = 0
  const atproto: AtprotoAuthentication = {
    async begin(handle) {
      if (handle === 'unavailable.test') throw new Error('Cannot resolve the account')
      assert.ok(handle === aliceAccount.handle || handle === identityOnly.handle)
      const callbackState = `state-${++starts}`
      return {
        authorizationUrl: new URL(`https://login.example.org/authorize?state=${callbackState}`),
        callbackState,
        async complete(params) {
          if (params.has('error')) throw new Error('Cancelled')
          if (handle === identityOnly.handle) return { account: identityOnly }
          return { account: aliceAccount, bookmarkFetch: async () => Response.json(callbackState) }
        },
      }
    },
  }
  const store = createForumEmailStore()
  context.after(() => store.close())
  const emails = createForumEmails({
    ...persistence, store, origin,
    from: 'Open Online Forums <digest@example.org>', replyTo: 'digest@example.org', postalAddress: '100 Test Avenue',
    sender: { async send() { throw new Error('Unexpected email handoff') } },
  })
  const api = createForumApi({
    origin, atproto, persistence, sessionNow: () => now, mail: { emails },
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
  async function start(handle: string, returnTo = '/create-forum', bookmark?: unknown) {
    const response = await request('/api/auth/start', { method: 'POST', body: { handle, returnTo, bookmark } })
    assert.equal(response.status, 200)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    const { authorizationUrl } = response.body as { authorizationUrl: string }
    const { search } = new URL(authorizationUrl)
    return `/api/auth/callback${search}&code=approved`
  }
  return { request, start }
}

test('the demo sends only its Lettermint test address and captures other addresses in the subscribing browser', { timeout: 10_000 }, async context => {
  const deliveries: ForumEmailMessage[] = []
  let sentRejoin!: () => void
  const rejoin = new Promise<void>(resolve => { sentRejoin = resolve })
  const api = createDemoForumApi({
    origin, seed: false,
    now: () => new Date('2026-12-20T09:00:00Z'),
    atproto: { async begin() { assert.fail('The demo sign-in skips ATproto.') } },
    mail: {
      from: 'Open Online Forums <digest@example.org>', replyTo: 'digest@example.org', postalAddress: '100 Test Avenue',
      sender: { async send(message) {
        deliveries.push(message)
        if (deliveries.length === 1) return { status: 'quota' }
        if (message.kind === 'rejoin') sentRejoin()
        return { status: 'accepted', providerMessageId: message.key }
      } },
    },
  })
  context.after(() => api.close())
  const publisher = browser(api)
  const simulation = browser(api)
  const reader = browser(api)
  const post = (body?: unknown) => ({ method: 'POST', body })
  const inbox = '/api/demo/inbox'
  const advanceDay = '/api/demo/advance-day'
  assert.equal((await publisher.request('/api/sign-in', post({ account: 'bob' }))).status, 200)
  const created = await publisher.request('/api/forums', post({ name: 'Local mail routing' }))
  assert.equal(created.status, 201)
  const { id } = created.body as { id: string }
  const subscribe = `/api/forums/${id}/subscribe`
  assert.equal((await simulation.request(subscribe, post({ email: 'OK@LETTERMint.DEV' }))).status, 200)
  assert.equal((await reader.request(subscribe, post({ email: 'private@example.org' }))).status, 200)
  assert.equal((await publisher.request(`/api/forums/${id}/sessions`, post({
    title: 'The new session', abstract: 'Notes on the method.', estimatedDurationMinutes: 5, presentationLanguage: 'English', format: 'talk',
  }))).status, 201)
  assert.equal(deliveries.length, 0)

  assert.equal((await publisher.request(advanceDay, post())).status, 200)
  assert.deepEqual(deliveries.map(({ to, kind }) => ({ to, kind })), [{ to: 'ok@lettermint.dev', kind: 'digest' }])
  assert.deepEqual((await simulation.request(inbox)).body, [])
  assert.deepEqual((await publisher.request(inbox)).body, [])
  const captured = (await reader.request(inbox)).body as { html: string }[]
  assert.equal(captured.length, 1)
  assert.match(captured[0].html, /The new session/)
  assert.ok(!Object.hasOwn(captured[0], 'to'))

  assert.equal((await publisher.request(advanceDay, post())).status, 200)
  const unsubscribe = deliveries[1].html.match(/\/email\/forum\/unsubscribe\?token=[^"<]+/)?.[0]
  assert.ok(unsubscribe)
  assert.equal((await simulation.request(`/api${unsubscribe}`, post())).status, 200)
  assert.equal((await simulation.request(subscribe, post({ email: 'ok@lettermint.dev' }))).status, 200)
  await rejoin
  assert.deepEqual(deliveries.map(({ to, kind }) => ({ to, kind })), [
    { to: 'ok@lettermint.dev', kind: 'digest' },
    { to: 'ok@lettermint.dev', kind: 'digest' },
    { to: 'ok@lettermint.dev', kind: 'rejoin' },
  ])
  assert.deepEqual((await simulation.request(inbox)).body, [])
  assert.deepEqual((await reader.request(inbox)).body, captured)
})

test('hosted routes allow public reads and email signup, require sign-in to publish, and disable demo endpoints', async context => {
  const { api } = givenForumApi(context)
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
  const signup = await visitor.request(subscriptionPath, { method: 'POST', body: { email: 'test@example.org' } })
  assert.equal(signup.status, 200)
  assert.equal(signup.body, null)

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

test('hosted OAuth callbacks expire and bind to their initiating browser', async context => {
  const { api, advance } = givenForumApi(context)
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

test('hosted actions require their configured origin and bounded request data', async context => {
  const { api } = givenForumApi(context)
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

async function givenInterestApi(context: TestContext, beforeWrite?: () => Promise<void>) {
  const { persistence, givenForum, givenTalk } = forumPublicationFixture()
  const forum = await givenForum()
  const talk = await givenTalk(forum)
  const actions: unknown[] = []
  const { api, advance } = givenForumApi(context, {
    ...persistence,
    bookmarks: {
      async setInterest(did, sessionId, interested, write) {
        assert.ok(write)
        await beforeWrite?.()
        const grant = await (await write('/xrpc/com.atproto.repo.getRecord')).json()
        actions.push({ did, sessionId, interested, grant })
        await persistence.bookmarks.setInterest(did, sessionId, interested)
      },
    },
  })
  const path = `/api/forums/${forum.id}`
  return {
    api, advance, actions,
    target: { forumId: forum.id, sessionId: talk.id },
    destination: sessionPath(forum.slug, talk.slug),
    interests: `${path}/interests`,
    bookmark: `${path}/sessions/${talk.id}/bookmark`,
  }
}

const mark = { method: 'POST', body: { expectedDid: aliceAccount.did, interested: true } }

test('interest uses the active browser grant, verifies the expected account and returns only counts and viewer status', async context => {
  const { api, advance, actions, target, destination, interests, bookmark } = await givenInterestApi(context)
  const { sessionId } = target
  const reader = browser(api)
  const other = browser(api)
  assert.equal((await reader.request(bookmark, mark)).status, 401)
  assert.deepEqual((await reader.request(interests)).body, [{ sessionId, count: 1, interested: false }])
  const result = await reader.request(await reader.start(aliceAccount.handle, destination))
  assert.equal(result.headers.get('location'), destination)
  assert.deepEqual((await reader.request('/api/session')).body, aliceAccount)
  assert.deepEqual((await reader.request(interests)).body, [{ sessionId, count: 1, interested: false }])
  assert.equal((await reader.request('/api/forums/missing/interests')).status, 404)
  assert.equal((await reader.request(bookmark, { ...mark, headers: { origin: 'https://other.example.org' } })).status, 403)
  assert.equal((await reader.request(bookmark, { ...mark, body: { interested: true } })).status, 400)
  assert.equal((await reader.request(bookmark, { ...mark, body: { ...mark.body, interested: 'true' } })).status, 400)
  assert.equal((await reader.request(bookmark, { ...mark, body: { ...mark.body, expectedDid: alice.did } })).status, 409)
  assert.equal((await reader.request(bookmark.replace(sessionId, 'missing'), mark)).status, 404)
  assert.deepEqual(actions, [])
  assert.deepEqual((await reader.request(bookmark, mark)).body, { sessionId, count: 2, interested: true })
  assert.deepEqual((await other.request(interests)).body, [{ sessionId, count: 2, interested: false }])
  await other.request(await other.start(aliceAccount.handle))
  assert.deepEqual((await other.request(interests)).body, [{ sessionId, count: 2, interested: true }])
  await reader.request('/api/sign-out', { method: 'POST' })
  assert.equal((await reader.request(bookmark, mark)).status, 401)
  const removal = { ...mark, body: { ...mark.body, interested: false } }
  assert.deepEqual((await other.request(bookmark, removal)).body, { sessionId, count: 1, interested: false })
  advance(12)
  assert.equal((await other.request(bookmark, mark)).status, 401)
  assert.deepEqual(actions, [
    { did: aliceAccount.did, sessionId, interested: true, grant: 'state-1' },
    { did: aliceAccount.did, sessionId, interested: false, grant: 'state-2' },
  ])
})

test('only the initiating browser can retry and resume the explicit mark once for the exact talk', async context => {
  const { api, actions, target, destination, bookmark } = await givenInterestApi(context)
  const reader = browser(api)
  const other = browser(api)
  const attempt = (returnTo: string, bookmark: unknown) => ({
    method: 'POST', body: { handle: aliceAccount.handle, returnTo, bookmark },
  })
  assert.equal((await reader.request('/api/auth/start', attempt('/other/talk', target))).status, 400)
  const start = await reader.start(aliceAccount.handle, destination, target)
  const cancelled = await reader.request(start.replace('code=approved', 'error=access_denied'))
  const retry = new URL(cancelled.headers.get('location')!, origin)
  assert.equal(retry.pathname, '/sign-in')
  assert.equal(retry.searchParams.get('returnTo'), destination)
  const pending = retry.hash.split('=')[1]
  assert.ok(pending)
  assert.equal((await other.request('/api/auth/start', attempt(destination, pending))).status, 409)
  assert.equal((await reader.request('/api/auth/start', attempt('/other/talk', pending))).status, 409)
  const failedLookup = await reader.request('/api/auth/start', {
    method: 'POST', body: { handle: 'unavailable.test', returnTo: destination, bookmark: pending },
  })
  assert.equal(failedLookup.status, 400)
  const callback = await reader.start(aliceAccount.handle, destination, pending)
  const completed = await reader.request(callback)
  const [path, intent] = completed.headers.get('location')!.split('#bookmark=')
  assert.equal(path, destination)
  assert.ok(intent)
  assert.notEqual(intent, pending)
  assert.match((await reader.request(callback)).headers.get('location')!, /^\/sign-in/)
  await other.request(await other.start(aliceAccount.handle))
  const save = { ...mark, body: { ...mark.body, intent } }
  assert.equal((await other.request(bookmark, save)).status, 409)
  assert.equal((await reader.request(bookmark, { ...mark, body: { ...mark.body, intent: pending } })).status, 409)
  assert.equal((await reader.request(bookmark.replace(target.sessionId, 'other'), save)).status, 409)
  assert.equal((await reader.request(bookmark, { ...save, body: { ...save.body, interested: false } })).status, 409)
  assert.deepEqual(actions, [])
  const attempts = await Promise.all([reader.request(bookmark, save), reader.request(bookmark, save)])
  assert.deepEqual(attempts.map(response => response.status).sort(), [200, 409])
  assert.equal(actions.length, 1)
})

test('a queued participant request cannot use credentials after sign-out', async context => {
  const { api, actions, bookmark } = await givenInterestApi(context, async () => {
    await reader.request('/api/sign-out', { method: 'POST' })
  })
  const reader = browser(api)
  await reader.request(await reader.start(aliceAccount.handle))
  assert.equal((await reader.request(bookmark, mark)).status, 409)
  assert.deepEqual(actions, [])
})

test('an unused bookmark intent expires and cannot follow the same DID into another session', async context => {
  const { api, actions, advance, target, destination, bookmark } = await givenInterestApi(context)
  const reader = browser(api)
  const signIn = async () => {
    const result = await reader.request(await reader.start(aliceAccount.handle, destination, target))
    const intent = result.headers.get('location')!.split('#bookmark=')[1]
    assert.ok(intent)
    return { ...mark, body: { ...mark.body, intent } }
  }
  const old = await signIn()
  await reader.request('/api/sign-out', { method: 'POST' })
  const fresh = await signIn()
  assert.equal((await reader.request(bookmark, old)).status, 409)
  advance(1)
  assert.equal((await reader.request(bookmark, fresh)).status, 409)
  assert.deepEqual(actions, [])
})

test('a hosted identity-only grant still permits publishing and never writes participant records', async context => {
  const { api, actions, target, destination, bookmark, interests } = await givenInterestApi(context)
  const reader = browser(api)
  const callback = await reader.start(identityOnly.handle, destination, target)
  const completed = await reader.request(callback)
  const intent = completed.headers.get('location')!.split('#bookmark=')[1]
  assert.ok(intent)
  const save = { ...mark, body: { expectedDid: identityOnly.did, interested: true, intent } }
  assert.equal((await reader.request(bookmark, save)).status, 403)
  assert.deepEqual(actions, [])
  assert.deepEqual((await reader.request(interests)).body, [{ sessionId: target.sessionId, count: 1, interested: false }])
  const forum = await reader.request('/api/forums', { method: 'POST', body: { name: 'Research', expectedDid: identityOnly.did } })
  assert.equal(forum.status, 201)
  assert.deepEqual((await reader.request('/api/session')).body, identityOnly)
})
