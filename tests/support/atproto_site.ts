import type { APIRequestContext } from '@playwright/test'
import { createServer, type PluginOption } from 'vite'
import { createForumApi } from '../../demo/forum_api.ts'
import type { AtprotoAuthentication } from '../../src/adapters/authentication/atproto/index.ts'
import { demoClientEntry, demoServerFileSystem } from '../../vite.config.ts'

export async function startAuthenticationSite(plugin?: PluginOption) {
  const starts: string[] = []
  const completions: string[] = []
  let releaseCallback = () => {}
  const slowCallback = new Promise<void>(resolve => { releaseCallback = resolve })
  const atproto: AtprotoAuthentication = {
    async begin(handle) {
      starts.push(handle)
      if (handle === 'unavailable.example.org') throw new Error('Account lookup failed.')
      const callbackState = `provider-state-${starts.length}`
      const authorizationUrl = new URL(`https://accounts.example.test/authorize/${starts.length}`)
      return {
        authorizationUrl,
        callbackState,
        async complete(params) {
          completions.push(handle)
          if (handle === 'slow.example.org') await slowCallback
          if (params.get('state') !== callbackState || params.get('code') !== 'approved') {
            throw new Error('Provider declined the request.')
          }
          return { account: { did: 'did:plc:authenticated-account', handle: 'verified.example.org' } }
        },
      }
    },
  }

  let api: ReturnType<typeof createForumApi> | undefined
  const server = await createServer({
    configFile: false,
    logLevel: 'silent',
    server: { host: '127.0.0.1', port: 0, cors: false, hmr: false, fs: demoServerFileSystem },
    plugins: [demoClientEntry(), plugin, {
      name: 'test-atproto-authentication',
      configureServer(vite) {
        vite.middlewares.use((request, response, next) => {
          const origin = new URL(vite.resolvedUrls!.local[0]).origin
          api ??= createForumApi({ origin, atproto })
          api(request, response, next)
        })
      },
    }],
  })
  async function close() {
    try {
      await server.close()
    } finally {
      await api?.close()
    }
  }
  try {
    await server.listen()
    const origin = new URL(server.resolvedUrls!.local[0]).origin
    return { origin, starts, completions, releaseCallback, close }
  } catch (error) {
    await close()
    throw error
  }
}

export function begin(request: APIRequestContext, origin: string, handle: string, returnTo: string) {
  return request.post(`${origin}/api/auth/start`, { headers: { Origin: origin }, data: { handle, returnTo } })
}

export function callbackUrl(origin: string, authorizationUrl: string, result = 'code=approved') {
  const attempt = new URL(authorizationUrl).pathname.split('/').at(-1)
  return `${origin}/api/auth/callback?state=provider-state-${attempt}&${result}`
}
