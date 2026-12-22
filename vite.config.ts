import { defineConfig, type CommonServerOptions, type ConfigEnv, type Connect, type HttpServer, type Plugin, type UserConfig } from 'vite'
import { createForumApi, lettermintTestRecipient } from './demo/forum_api.ts'
import { offlineDemoAccounts } from './demo/demo_accounts.ts'
import { readDemoMail } from './demo/mail.ts'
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

export function demoClientEntry({ lettermintPreview = false, accounts = offlineDemoAccounts }: {
  lettermintPreview?: boolean
  accounts?: ForumServices['accounts']
} = {}): Plugin {
  return {
    name: 'forum-demo-client',
    config() {
      return {
        define: {
          __DEMO_AUTHOR_DIDS__: JSON.stringify({ alice: accounts.alice.did, bob: accounts.bob.did }),
        },
      }
    },
    transformIndexHtml: {
      order: 'pre',
      handler: html => ({
        html: html.replace('/production/client.tsx', '/demo/main.tsx'),
        tags: lettermintPreview ? [{ tag: 'meta', attrs: { name: 'demo-email-delivery', content: lettermintTestRecipient } }] : [],
      }),
    },
  }
}

export function demoViteConfig(mode: string, { terminal = false, ...services }: ForumServices & { terminal?: boolean } = {}): UserConfig {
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
    middlewares.use((request, response, next) => {
      setup()(request, response, next)
    })
    return setup
  }

  return {
    envDir: false,
    plugins: [demoClientEntry({ lettermintPreview: Boolean(services.mail), accounts: services.accounts }), {
      name: 'forum-demo',
      configureServer(server) {
        const setup = registerForumApi(server, server.config.server)
        if (!terminal) return
        server.httpServer?.once('listening', () => {
          server.bindCLIShortcuts({ customShortcuts: [{
            key: 'next-day', description: 'advance the demo to the next email cutoff',
            async action() {
              const result = await setup().advanceDeliveryDay().catch(() => undefined)
              if (result?.attempts === 0) {
                console.log('No mail was due. Subscribe, publish a new session in the same forum, then enter next-day.')
              } else if (result?.captures) {
                const localUrl = server.resolvedUrls?.local[0]
                if (localUrl) {
                  console.log(`Captured mail is available in the subscribing browser\n${new URL('/api/demo/inbox', localUrl).href}`)
                }
              }
            },
          }] })
          // Vite prints its Local URL after the listening event settles.
          setImmediate(() => {
            const localUrl = server.resolvedUrls?.local[0]
            if (!server.httpServer?.listening || !localUrl) return
            const forumUrl = new URL('urban-bird-ecology', localUrl).href
            const signup = services.mail
              ? `${lettermintTestRecipient} for a Lettermint preview`
              : 'an example address for local capture'
            console.log([
              '',
              `1. Subscribe by email with ${signup}.`,
              `   ${forumUrl}`,
              '2. In another browser profile, sign in as Bob and publish in the same forum.',
              '3. Enter next-day here to send the digest.',
            ].join('\n'))
          })
        })
      },
      configurePreviewServer(server) {
        registerForumApi(server, server.config.preview)
      },
      async closeBundle() {
        if (this.environment.name === 'client') await api?.close()
      },
    }],
    build: { outDir: 'dist-demo' },
    server: { ...localServer, port: 5173, fs: demoServerFileSystem },
    preview: { ...localServer, port: 4173 },
  }
}

export async function projectViteConfig(
  { command, mode, isPreview }: ConfigEnv,
  mailFile = new URL('./.env', import.meta.url),
): Promise<UserConfig> {
  if (command === 'build' && mode !== 'demo') return { envDir: false }
  const terminal = command === 'serve' && mode === 'demo' && !isPreview
  const mail = terminal ? await readDemoMail(mailFile) : undefined
  return demoViteConfig(mode, { mail, terminal })
}

export default defineConfig(projectViteConfig)
