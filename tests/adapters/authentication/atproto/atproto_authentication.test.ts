import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import { AtprotoHandleResolverNode, NodeOAuthClient } from '@atproto/oauth-client-node'
import {
  atprotoClientMetadataPath,
  createAtprotoAuthentication,
  hostedAtprotoClientMetadata,
} from '../../../../src/adapters/authentication/atproto/index.ts'
import { BookmarkPermissionRequired } from '../../../../src/ports/repositories/bookmark_repository.ts'

const redirectUri = 'http://127.0.0.1:5173/api/auth/callback'
const namespace = 'org.openonlineforums'
const hostedScope = 'atproto repo:org.openonlineforums.bookmark?action=create&action=delete'
const hostedCallback = 'https://forums.example.org/api/auth/callback'
const issuer = 'https://login.atproto.test'
const pds = 'https://pds.atproto.test'
const aliceDid = 'did:plc:ewvi7nxzyoun6zhxrhs64oiz'
const bobDid = 'did:plc:ty5uu6oa7erm6zsb3wi5eazv'
const aliceHandle = 'alice.example.org'
const bobHandle = 'bob.example.org'

function givenAtprotoProvider(context: TestContext, options: {
  authorizedDid?: string
  authorizationEndpoint?: string
  parEndpoint?: string
  redirectUri?: string
  grantedScope?: string
  rejectTokens?: number
  unavailable?: boolean
} = {}) {
  const handles = new Map([[aliceHandle, aliceDid], [bobHandle, bobDid]])
  const aliases = new Map([[aliceDid, aliceHandle], [bobDid, bobHandle]])
  const authorizationRequests: URLSearchParams[] = []
  const tokenRequests: URLSearchParams[] = []
  const writes: Request[] = []

  context.mock.method(AtprotoHandleResolverNode.prototype, 'resolve', async (handle: string) =>
    handles.get(handle) ?? null,
  )

  const providerFetch: typeof fetch = async (input, init) => {
    const request = new Request(input, init)
    const url = new URL(request.url)

    if (url.origin === 'https://plc.directory') {
      const did = decodeURIComponent(url.pathname.slice(1))
      const handle = aliases.get(did)
      assert.ok(handle)
      return Response.json({
        id: did,
        alsoKnownAs: [`at://${handle}`],
        service: [{
          id: '#atproto_pds',
          type: 'AtprotoPersonalDataServer',
          serviceEndpoint: pds,
        }],
      })
    }

    switch (url.href) {
      case `${pds}/.well-known/oauth-protected-resource`:
        return Response.json({ resource: pds, authorization_servers: [issuer] })
      case `${issuer}/.well-known/oauth-authorization-server`:
        return Response.json({
          issuer,
          authorization_endpoint: options.authorizationEndpoint ?? `${issuer}/authorize`,
          token_endpoint: `${issuer}/token`,
          pushed_authorization_request_endpoint: options.parEndpoint ?? `${issuer}/par`,
          require_pushed_authorization_requests: true,
          client_id_metadata_document_supported: true,
          authorization_response_iss_parameter_supported: true,
          dpop_signing_alg_values_supported: ['ES256'],
          token_endpoint_auth_methods_supported: ['none'],
        })
      case `${issuer}/par`:
        assert.equal(request.method, 'POST')
        assert.ok(request.headers.has('DPoP'))
        authorizationRequests.push(new URLSearchParams(await request.text()))
        return Response.json({ request_uri: 'urn:example:auth-request', expires_in: 60 }, {
          headers: { 'DPoP-Nonce': 'provider-nonce' },
        })
      case `${issuer}/token`:
        assert.equal(request.method, 'POST')
        assert.equal(request.redirect, 'error')
        assert.ok(request.headers.has('DPoP'))
        tokenRequests.push(new URLSearchParams(await request.text()))
        return Response.json({
          sub: options.authorizedDid ?? aliceDid,
          token_type: 'DPoP',
          scope: options.grantedScope ?? 'atproto',
          access_token: 'test-access-token-' + tokenRequests.length,
          refresh_token: 'test-refresh-token',
        }, { headers: { 'DPoP-Nonce': 'provider-nonce' } })
      case `${pds}/xrpc/com.atproto.repo.createRecord`:
      case `${pds}/xrpc/com.atproto.repo.deleteRecord`:
        if (options.unavailable) throw new Error('PDS unavailable')
        writes.push(request)
        if (writes.length <= (options.rejectTokens ?? 0)) {
          return new Response(null, { status: 401, headers: { 'WWW-Authenticate': 'DPoP error="invalid_token"' } })
        }
        return Response.json({})
      default:
        assert.fail(`Unexpected request to ${url.origin}${url.pathname}`)
    }
  }
  const authentication = createAtprotoAuthentication(options.redirectUri ?? redirectUri, {
    lexiconNamespace: namespace, fetch: providerFetch,
  })

  return {
    authentication, writes,
    authorizationRequests,
    tokenRequests,
    changeHandle(handle: string) {
      handles.delete(aliceHandle)
      handles.set(handle, aliceDid)
      aliases.set(aliceDid, handle)
    },
    disconnectHandle() {
      handles.delete(aliceHandle)
    },
    callback(state: string) {
      return new URLSearchParams({ state, code: 'provider-code', iss: issuer })
    },
  }
}

test('ATproto OAuth returns the verified account and consumes its callback state once', async context => {
  const provider = givenAtprotoProvider(context)

  const attempt = await provider.authentication.begin('  @Alice.Example.ORG  ')
  const request = provider.authorizationRequests[0]
  const callback = provider.callback(attempt.callbackState)

  assert.equal(attempt.authorizationUrl.origin, issuer)
  assert.equal(attempt.authorizationUrl.pathname, '/authorize')
  assert.equal(attempt.authorizationUrl.searchParams.get('request_uri'), 'urn:example:auth-request')
  assert.ok(attempt.callbackState)
  assert.equal(request.get('state'), attempt.callbackState)
  assert.equal(request.get('login_hint'), aliceHandle)
  assert.equal(request.get('redirect_uri'), redirectUri)
  assert.equal(request.get('scope'), 'atproto')
  assert.equal(request.get('code_challenge_method'), 'S256')
  assert.ok(request.get('code_challenge'))
  assert.equal(new URL(request.get('client_id') ?? '').origin, 'http://localhost')

  const [account, replay] = await Promise.allSettled([attempt.complete(callback), attempt.complete(callback)])

  assert.deepEqual(account, { status: 'fulfilled', value: { account: { did: aliceDid, handle: aliceHandle } } })
  assert.equal(replay.status, 'rejected')
  assert.equal(provider.tokenRequests.length, 1)
  assert.equal(provider.tokenRequests[0].get('code'), 'provider-code')
  assert.ok(provider.tokenRequests[0].get('code_verifier'))
})

test('an unmatched or canceled callback grants no account', async context => {
  const provider = givenAtprotoProvider(context)
  const attempt = await provider.authentication.begin(aliceHandle)

  await assert.rejects(attempt.complete(provider.callback('wrong-state')))
  await assert.rejects(attempt.complete(new URLSearchParams({ state: attempt.callbackState, error: 'access_denied' })))
  await assert.rejects(attempt.complete(provider.callback(attempt.callbackState)))
  assert.equal(provider.tokenRequests.length, 0)
})

test('an account selected at the provider must match the DID requested at sign-in', async context => {
  const provider = givenAtprotoProvider(context, { authorizedDid: bobDid })
  const attempt = await provider.authentication.begin(aliceHandle)

  await assert.rejects(attempt.complete(provider.callback(attempt.callbackState)))
  assert.equal(provider.tokenRequests.length, 1)
})

test('sign-in uses the verified current handle if the requested account changes it during consent', async context => {
  const provider = givenAtprotoProvider(context)
  const attempt = await provider.authentication.begin(aliceHandle)

  provider.changeHandle('alicia.example.org')
  const account = await attempt.complete(provider.callback(attempt.callbackState))

  assert.deepEqual(account, { account: { did: aliceDid, handle: 'alicia.example.org' } })
})

test('sign-in fails if the returned DID has no bidirectionally verified handle', async context => {
  const provider = givenAtprotoProvider(context)
  const attempt = await provider.authentication.begin(aliceHandle)

  provider.disconnectHandle()

  await assert.rejects(attempt.complete(provider.callback(attempt.callbackState)))
})

test('sign-in starts with a handle and refuses insecure provider endpoints', async context => {
  const provider = givenAtprotoProvider(context, { authorizationEndpoint: 'http://127.0.0.1/authorize' })

  await assert.rejects(provider.authentication.begin(aliceDid))
  await assert.rejects(provider.authentication.begin('https://login.example.org'))
  await assert.rejects(provider.authentication.begin(aliceHandle), /HTTPS/)
})

test('OAuth requests cannot send data to an HTTP provider endpoint', async context => {
  const provider = givenAtprotoProvider(context, { parEndpoint: 'http://127.0.0.1/par' })

  await assert.rejects(provider.authentication.begin(aliceHandle), /HTTP/i)
  assert.equal(provider.authorizationRequests.length, 0)
})

test('sign-in requires a state recorded by the OAuth library', async context => {
  const provider = givenAtprotoProvider(context)
  context.mock.method(NodeOAuthClient.prototype, 'authorize', async () => new URL(`${issuer}/authorize`))

  await assert.rejects(provider.authentication.begin(aliceHandle), /Could not start ATproto authentication/)
})

test('hosted OAuth requests only identity and bookmark creation and deletion, allowing identity-only sign-in', async context => {
  const origin = 'https://forums.example.org'
  const callback = `${origin}/api/auth/callback`
  const metadata = hostedAtprotoClientMetadata(origin, namespace)
  assert.equal(metadata.client_id, `${origin}${atprotoClientMetadataPath}`)
  assert.deepEqual(metadata.redirect_uris, [callback])
  assert.deepEqual(metadata.grant_types, ['authorization_code', 'refresh_token'])
  assert.equal(metadata.token_endpoint_auth_method, 'none')
  assert.equal(metadata.dpop_bound_access_tokens, true)
  assert.equal(metadata.scope, hostedScope)

  const provider = givenAtprotoProvider(context, { redirectUri: callback })
  const attempt = await provider.authentication.begin(aliceHandle)
  const request = provider.authorizationRequests[0]
  assert.equal(request.get('client_id'), metadata.client_id)
  assert.equal(request.get('redirect_uri'), callback)
  assert.equal(request.get('scope'), hostedScope)
  assert.deepEqual(await attempt.complete(provider.callback(attempt.callbackState)), { account: { did: aliceDid, handle: aliceHandle } })
  assert.equal(provider.tokenRequests[0].get('redirect_uri'), callback)
})

test('hosted OAuth requires a canonical HTTPS origin and the exact callback path', () => {
  assert.throws(() => hostedAtprotoClientMetadata('http://forums.example.org', namespace), /HTTPS/)
  assert.throws(() => hostedAtprotoClientMetadata('https://forums.example.org:8443', namespace), /HTTPS/)
  assert.throws(() => hostedAtprotoClientMetadata('https://forums.example.org/some-page', namespace), /HTTPS/)
  assert.throws(() => createAtprotoAuthentication('https://forums.example.org/other-callback'), /callback/)
  assert.throws(() => createAtprotoAuthentication(hostedCallback), /namespace/)
})

test('a hosted grant uses SDK DPoP at the participant PDS and refreshes a rejected token', async context => {
  const provider = givenAtprotoProvider(context, {
    redirectUri: hostedCallback, grantedScope: hostedScope, rejectTokens: 1,
  })
  const attempt = await provider.authentication.begin(aliceHandle)
  const grant = await attempt.complete(provider.callback(attempt.callbackState))
  assert.deepEqual(grant.account, { did: aliceDid, handle: aliceHandle })
  assert.ok(grant.bookmarkFetch)
  assert.equal(provider.writes.length, 0)
  for (const action of ['createRecord', 'deleteRecord']) {
    const response = await grant.bookmarkFetch(`/xrpc/com.atproto.repo.${action}`, { method: 'POST', body: '{}' })
    assert.equal(response.status, 200)
  }
  assert.deepEqual(provider.writes.map(req => req.headers.get('authorization')), [
    'DPoP test-access-token-1', 'DPoP test-access-token-2', 'DPoP test-access-token-2',
  ])
  for (const request of provider.writes) {
    assert.ok(request.headers.has('DPoP'))
    assert.equal(request.redirect, 'error')
  }
  assert.equal(provider.tokenRequests[1].get('grant_type'), 'refresh_token')
  assert.equal(provider.tokenRequests[1].get('refresh_token'), 'test-refresh-token')
})

test('a partial grant never enables a participant writer', async context => {
  const provider = givenAtprotoProvider(context, {
    redirectUri: hostedCallback, grantedScope: 'atproto repo:org.openonlineforums.bookmark?action=create',
  })
  const attempt = await provider.authentication.begin(aliceHandle)
  const grant = await attempt.complete(provider.callback(attempt.callbackState))
  assert.equal(grant.bookmarkFetch, undefined)
  assert.equal(grant.account.did, aliceDid)
})

test('the SDK drops a rejected grant independently of the signed-in account', async context => {
  const provider = givenAtprotoProvider(context, {
    redirectUri: hostedCallback, grantedScope: hostedScope, rejectTokens: 2,
  })
  const attempt = await provider.authentication.begin(aliceHandle)
  const grant = await attempt.complete(provider.callback(attempt.callbackState))
  assert.ok(grant.bookmarkFetch)
  const path = '/xrpc/com.atproto.repo.createRecord'
  assert.equal((await grant.bookmarkFetch(path, { method: 'POST' })).status, 401)
  await assert.rejects(grant.bookmarkFetch(path, { method: 'POST' }), BookmarkPermissionRequired)
  assert.equal(grant.account.did, aliceDid)
  assert.equal(provider.writes.length, 2)
})

test('an unreachable participant PDS is a retryable error independent of permission', async context => {
  const provider = givenAtprotoProvider(context, {
    redirectUri: hostedCallback, grantedScope: hostedScope, unavailable: true,
  })
  const attempt = await provider.authentication.begin(aliceHandle)
  const grant = await attempt.complete(provider.callback(attempt.callbackState))
  assert.ok(grant.bookmarkFetch)
  await assert.rejects(grant.bookmarkFetch('/xrpc/com.atproto.repo.createRecord', { method: 'POST' }),
    error => !(error instanceof BookmarkPermissionRequired))
})
