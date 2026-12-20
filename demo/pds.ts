import { once } from 'node:events'
import type { ViteDevServer } from 'vite'
import { startTestPds, type TestPds } from '../tests/adapters/persistence/atproto/fixtures/index.ts'
import { startPdsServer } from './pds_server.ts'

const shutdown = new AbortController()
const stop = () => shutdown.abort()
process.once('SIGINT', stop)
process.once('SIGTERM', stop)

let pds: TestPds | undefined
let server: ViteDevServer | undefined
try {
  pds = await startTestPds()
  if (!shutdown.signal.aborted) {
    server = await startPdsServer(pds, { port: 5173, seed: true, onClose: pds.close })
  }
  if (server && !shutdown.signal.aborted) {
    server.printUrls()
    console.log(`  Local ATproto PDS: ${pds.service}`)
    await Promise.race([
      once(shutdown.signal, 'abort'),
      once(server.httpServer!, 'close'),
    ])
  }
} finally {
  try {
    await server?.close()
  } finally {
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
    await pds?.close()
  }
}
