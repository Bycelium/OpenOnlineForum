import { once } from 'node:events'
import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { atprotoCallbackPath, createAtprotoAuthentication } from '../src/adapters/authentication/atproto/index.ts'
import { createAtprotoPersistence } from '../src/adapters/persistence/atproto/index.ts'
import { readHostedConfig } from './config.ts'
import { createHostedHandler } from './server.ts'

async function run() {
  const shutdown = new AbortController()
  const stop = () => shutdown.abort()
  const stopping = once(shutdown.signal, 'abort')
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  let persistence: Awaited<ReturnType<typeof createAtprotoPersistence>> | undefined
  try {
    const config = await readHostedConfig(process.env)
    persistence = await createAtprotoPersistence({ ...config.pds, appViewPath: config.appViewPath, initialSync: 'background' })
    const handler = await createHostedHandler({
      origin: config.origin,
      atproto: createAtprotoAuthentication(`${config.origin}${atprotoCallbackPath}`),
      persistence,
      assetsDirectory: fileURLToPath(new URL('../dist/', import.meta.url)),
    })
    if (shutdown.signal.aborted) return

    const server = createServer({
      headersTimeout: 10_000,
      requestTimeout: 30_000,
      connectionsCheckingInterval: 1_000,
      maxHeaderSize: 16_384,
    }, handler)
    const closed = once(server, 'close')
    try {
      await Promise.race([once(server.listen(config.port, config.host), 'listening'), closed])
      console.log(`Hosted forums listening on ${config.host} port ${config.port} for ${config.origin}.`)
      await Promise.race([stopping, closed])
    } finally {
      if (server.listening) {
        const deadline = setTimeout(() => server.closeAllConnections(), 10_000).unref()
        try {
          await server[Symbol.asyncDispose]()
        } finally {
          clearTimeout(deadline)
        }
      }
    }
  } finally {
    persistence?.close()
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
  }
}

try {
  await run()
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Hosted server could not start.')
  process.exitCode = 1
}
