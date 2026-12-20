import { createSafeFetch } from '@atproto-labs/fetch-node'
import {
  AtprotoHandleResolverNode,
  buildAtprotoLoopbackClientMetadata,
  NodeOAuthClient,
  requestLocalLock,
  type Fetch,
  type NodeSavedState,
} from '@atproto/oauth-client-node'
import type { Account } from '../../../domain/account.ts'

export interface AtprotoAuthentication {
  begin(handle: string): Promise<AtprotoAuthenticationAttempt>
}

export interface AtprotoAuthenticationAttempt {
  readonly authorizationUrl: URL
  readonly callbackState: string
  complete(params: URLSearchParams): Promise<Account>
}

async function discardProviderSession(): Promise<undefined> {
  return undefined
}

export function createAtprotoAuthentication(
  redirectUri: `http://127.0.0.1:${string}`,
  fetch?: Fetch,
): AtprotoAuthentication {
  const clientMetadata = buildAtprotoLoopbackClientMetadata({ scope: 'atproto', redirect_uris: [redirectUri] })
  const providerFetch = createSafeFetch({ fetch, allowCustomPort: true })
  const handleResolver = new AtprotoHandleResolverNode({ fetch })

  return {
    async begin(input) {
      const handle = input.trim().replace(/^@/, '')
      if (handle.includes(':')) throw new Error('Enter an ATproto handle.')

      const states = new Map<string, NodeSavedState>()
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
        // The forum needs the verified account for its own browser session.
        sessionStore: {
          get: discardProviderSession,
          set: discardProviderSession,
          del: discardProviderSession,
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
          const { session } = await client.callback(params)
          if (session.did !== requested.did) throw new Error('The provider returned a different ATproto account.')

          const account = await client.identityResolver.resolve(session.did, {
            noCache: true,
            signal: AbortSignal.timeout(15_000),
          })
          if (account.handle === 'handle.invalid') throw new Error('The ATproto handle could not be verified.')

          return { did: session.did, handle: account.handle }
        },
      }
    },
  }
}
