import { createSafeFetch } from '@atproto-labs/fetch-node'
import {
  AtprotoHandleResolverNode,
  buildAtprotoLoopbackClientMetadata,
  isExpectedSessionError,
  NodeOAuthClient,
  requestLocalLock,
  type Fetch,
  type OAuthClientMetadataInput,
  type NodeSavedSession,
  type NodeSavedState,
} from '@atproto/oauth-client-node'
import type { Account } from '../../../domain/account.ts'
import { BookmarkPermissionRequired, type BookmarkFetch } from '../../../ports/repositories/bookmark_repository.ts'

export interface AtprotoAuthentication {
  begin(handle: string): Promise<AtprotoAuthenticationAttempt>
}

export interface AtprotoAuthenticationAttempt {
  readonly authorizationUrl: URL
  readonly callbackState: string
  complete(params: URLSearchParams): Promise<AtprotoGrant>
}

export interface AtprotoGrant {
  readonly account: Account
  readonly bookmarkFetch?: BookmarkFetch
}

export const atprotoClientMetadataPath = '/oauth-client-metadata.json'
export const atprotoCallbackPath = '/api/auth/callback'

export function hostedAtprotoClientMetadata(origin: string, lexiconNamespace: string) {
  const site = new URL(origin)
  if (site.protocol !== 'https:' || site.port || origin !== site.origin) {
    throw new Error('The hosted ATproto client requires a canonical HTTPS origin without a port.')
  }
  return {
    client_id: `${origin}${atprotoClientMetadataPath}`,
    client_name: 'Open Online Forums',
    client_uri: origin,
    application_type: 'web',
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    redirect_uris: [`https://${site.host}${atprotoCallbackPath}` as const],
    token_endpoint_auth_method: 'none',
    dpop_bound_access_tokens: true,
    scope: `atproto repo:${lexiconNamespace}.bookmark?action=create&action=delete`,
  } satisfies OAuthClientMetadataInput
}

export function createAtprotoAuthentication(
  redirectUri: string,
  { lexiconNamespace, fetch }: { lexiconNamespace?: string; fetch?: Fetch } = {},
): AtprotoAuthentication {
  const callback = new URL(redirectUri)
  if (redirectUri !== `${callback.origin}${atprotoCallbackPath}`) {
    throw new Error('Use the exact ATproto authentication callback URL.')
  }
  const loopback = redirectUri.startsWith('http://127.0.0.1:')
  if (!loopback && !lexiconNamespace) throw new Error('A hosted deployment requires a lexicon namespace.')
  const clientMetadata = loopback
    ? buildAtprotoLoopbackClientMetadata({ scope: 'atproto', redirect_uris: [redirectUri as `http://127.0.0.1:${string}`] })
    : hostedAtprotoClientMetadata(callback.origin, lexiconNamespace!)
  const providerFetch = createSafeFetch({ fetch, allowCustomPort: true, timeout: 15_000 })
  const handleResolver = new AtprotoHandleResolverNode({ fetch })

  return {
    async begin(input) {
      const handle = input.trim().replace(/^@/, '')
      if (handle.includes(':')) throw new Error('Enter an ATproto handle.')

      const states = new Map<string, NodeSavedState>()
      // Each attempt owns its SDK store, including when two browsers sign in with the same DID.
      const grants = new Map<string, NodeSavedSession>()
      const client = new NodeOAuthClient({
        clientMetadata,
        handleResolver,
        fetch: (input, init) => providerFetch(input, { ...init, redirect: 'error' }),
        requestLock: requestLocalLock,
        stateStore: {
          async set(key, value) { states.set(key, value) },
          async get(key) {
            const value = states.get(key)
            states.delete(key)
            return value
          },
          async del(key) { states.delete(key) },
        },
        sessionStore: {
          async get(key) { return grants.get(key) },
          async set(key, value) { grants.set(key, value) },
          async del(key) { grants.delete(key) },
        },
      })

      const signal = AbortSignal.timeout(15_000)
      const requested = await client.identityResolver.resolve(handle, { signal })
      const authorizationUrl = await client.authorize(requested.did, { signal })
      if (authorizationUrl.protocol !== 'https:') throw new Error('The authorization provider must use HTTPS.')

      // The SDK passes the state to the provider through PAR and keeps it here.
      const [callbackState] = states.keys()
      if (!callbackState) throw new Error('Could not start ATproto authentication.')

      return {
        authorizationUrl,
        callbackState,
        async complete(params) {
          const { session } = await client.callback(params, { redirect_uri: clientMetadata.redirect_uris[0] })
          if (session.did !== requested.did) throw new Error('The provider returned a different ATproto account.')

          const account = await client.identityResolver.resolve(session.did, {
            noCache: true,
            signal: AbortSignal.timeout(15_000),
          })
          if (account.handle === 'handle.invalid') throw new Error('The ATproto handle could not be verified.')

          const identity = { did: session.did, handle: account.handle }
          if (loopback) return { account: identity }
          const token = await session.getTokenInfo(false)
          const granted = new Set(token.scope.split(' '))
          if (!clientMetadata.scope.split(' ').every(scope => granted.has(scope))) return { account: identity }
          const bookmarkFetch: BookmarkFetch = async (path, init) => {
            try {
              return await session.fetchHandler(path, init)
            } catch (error) {
              if (isExpectedSessionError(error)) throw new BookmarkPermissionRequired()
              throw error
            }
          }
          return { account: identity, bookmarkFetch }
        },
      }
    },
  }
}
