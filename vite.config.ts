import { defineConfig, type CommonServerOptions, type Connect, type HttpServer, type Plugin, type UserConfig } from 'vite'
import { createForumApi } from './demo/forum_api.ts'
import { createAtprotoAuthentication } from './src/adapters/authentication/atproto/index.ts'

const localServer = { host: '127.0.0.1', strictPort: true, cors: false } as const
type ForumServices = Pick<Parameters<typeof createForumApi>[0], 'persistence' | 'accounts' | 'seed' | 'mail' | 'now'>

export const demoServerFileSystem = {
  // Vite replaces its default deny list when a config supplies one.
  deny: [
    '.env',
    '.env.*',
    '*.{crt,pem,key,p12,pfx,cer,der}',
    '.npmrc',
    '.yarnrc.yml',
    '**/.git/**',
    '**/infra/.deploy/**',
  ],
}

export function demoClientEntry(realDelivery = false): Plugin {
  return {
    name: 'forum-demo-client',
    transformIndexHtml: {
      order: 'pre',
      handler: html => ({
        html: html.replace('/production/client.tsx', '/demo/main.tsx'),
        tags: realDelivery ? [{ tag: 'meta', attrs: { name: 'demo-email-delivery', content: 'real' } }] : [],
      }),
    },
  }
}

export function demoViteConfig(mode: string, services: ForumServices = {}): UserConfig {
  const now = mode === 'walkthrough' ? () => new Date('2026-12-19T09:00:00Z') : undefined
  let api: ReturnType<typeof createForumApi> | undefined

  function registerForumApi(server: { middlewares: Connect.Server; httpServer: HttpServer | null }, options: CommonServerOptions) {
    const { httpServer, middlewares } = server
    const { host, https, strictPort, cors } = options
    if (!httpServer || host !== localServer.host || https || !strictPort || cors !== false) {
      throw new Error(`The forum demo requires a local HTTP server at ${localServer.host} with a strict port and CORS disabled.`)
    }

    function setup() {
      if (!api) {
        const address = httpServer!.address()
        if (!address || typeof address === 'string' || address.address !== host) {
          throw new Error('The forum demo could not determine its local address.')
        }
        const origin = `http://${host}:${address.port}` as const
        const atproto = createAtprotoAuthentication(`${origin}/api/auth/callback`)
        api = createForumApi({ now, origin, atproto, ...services })
      }
      return api
    }
    if (services.mail) httpServer.once('listening', setup)
    middlewares.use((request, response, next) => {
      setup()(request, response, next)
    })
  }

  return {
    plugins: [demoClientEntry(Boolean(services.mail)), {
      name: 'forum-demo',
      configureServer: server => registerForumApi(server, server.config.server),
      configurePreviewServer: server => registerForumApi(server, server.config.preview),
      async closeBundle() {
        if (this.environment.name === 'client') await api?.close()
      },
    }],
    build: { outDir: 'dist-demo' },
    server: { ...localServer, port: 5173, fs: demoServerFileSystem },
    preview: { ...localServer, port: 4173 },
  }
}

export default defineConfig(({ command, mode }) =>
  command === 'build' && mode !== 'demo' ? {} : demoViteConfig(mode))
