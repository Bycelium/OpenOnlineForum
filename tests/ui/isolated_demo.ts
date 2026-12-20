import { createServer } from 'vite'
import { test as base } from './coverage/fixtures.ts'

export const test = base.extend<{ demoOrigin: string }>({
  async demoOrigin({}, use, testInfo) {
    const server = await createServer({
      configFile: testInfo.config.metadata.coverageConfig,
      mode: 'walkthrough',
      cacheDir: testInfo.outputPath('vite-cache'),
      server: { host: '127.0.0.1', port: 0 },
    })
    try {
      await server.listen()
      const origin = server.resolvedUrls?.local[0]
      if (!origin) throw new Error('No address for the walkthrough demo server.')
      await use(origin)
    } finally {
      await server.close()
    }
  },
})
