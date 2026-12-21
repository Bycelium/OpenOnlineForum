import { createServer, type ViteDevServer } from 'vite'
import { createAtprotoPersistence } from '../src/adapters/persistence/atproto/index.ts'
import type { TestPds } from '../tests/adapters/persistence/atproto/fixtures/index.ts'
import { demoViteConfig } from '../vite.config.ts'
import { seedDemoForums } from './seed_forums.ts'

interface PdsServerOptions {
  port: number
  seed: boolean
  cacheDir?: string
  onClose?: () => Promise<void>
}

export async function startPdsServer(
  { service, repoDid, password, accounts }: Pick<TestPds, 'service' | 'repoDid' | 'password' | 'accounts'>,
  { port, seed, cacheDir, onClose }: PdsServerOptions,
): Promise<ViteDevServer> {
  const persistence = await createAtprotoPersistence({ service, repoDid, password })
  try {
    if (seed) await seedDemoForums(persistence.forums, persistence.sessions, accounts)

    const config = demoViteConfig('development', { persistence, accounts, seed: false })
    const server = await createServer({
      ...config,
      configFile: false,
      cacheDir,
      server: { ...config.server, port },
      plugins: [
        ...(config.plugins ?? []),
        {
          name: 'forum-demo-pds-cleanup',
          async closeBundle() {
            if (this.environment.name === 'client') {
              persistence.close()
              await onClose?.()
            }
          },
        },
      ],
    })
    try {
      return await server.listen()
    } catch (error) {
      await server.close()
      throw error
    }
  } catch (error) {
    persistence.close()
    throw error
  }
}
