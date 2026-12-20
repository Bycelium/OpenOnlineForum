import type { Page } from '@playwright/test'
import { createServer } from 'vite'
import { createForumApi } from '../../demo/forum_api.ts'
import type { AtprotoAuthentication } from '../../src/adapters/atproto_authentication.ts'
import { test as base } from './coverage/fixtures.ts'
import { instrumentUi } from './coverage/vite.config.ts'

interface AuthenticationSite {
  origin: string
  starts: string[]
  completions: string[]
  releaseCallback: () => void
}

export const test = base.extend<{ authenticationSite: AuthenticationSite }>({
  async authenticationSite({}, use, testInfo) {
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
            return { did: 'did:plc:authenticated-account', handle: 'verified.example.org' }
          },
        }
      },
    }

    const server = await createServer({
      configFile: false,
      logLevel: 'silent',
      server: { host: '127.0.0.1', port: 0, cors: false, hmr: false },
      plugins: [testInfo.config.metadata.coverageConfig ? instrumentUi() : undefined, {
        name: 'test-atproto-authentication',
        configureServer(vite) {
          let api: ReturnType<typeof createForumApi> | undefined
          vite.middlewares.use((request, response, next) => {
            const origin = new URL(vite.resolvedUrls!.local[0]).origin
            api ??= createForumApi({ origin, atproto })
            api(request, response, next)
          })
        },
      }],
    })

    try {
      await server.listen()
      const origin = new URL(server.resolvedUrls!.local[0]).origin
      await use({ origin, starts, completions, releaseCallback })
    } finally {
      await server.close()
    }
  },
})

export function callbackUrl(origin: string, authorizationUrl: string, result = 'code=approved') {
  const attempt = new URL(authorizationUrl).pathname.split('/').at(-1)
  return `${origin}/api/auth/callback?state=provider-state-${attempt}&${result}`
}

export async function completeAtProvider(page: Page, authorizationUrl: string, destination: string) {
  await page.route(authorizationUrl, route => route.fulfill({
    contentType: 'text/html',
    body: `<a href="${destination.replaceAll('&', '&amp;')}">Return to forum</a>`,
  }))
  await page.goto(authorizationUrl)
  await page.getByRole('link', { name: 'Return to forum' }).click()
}
