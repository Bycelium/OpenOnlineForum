import { expect, test as base } from '@playwright/test'
import type { ViteDevServer } from 'vite'
import { startPdsServer } from '../../demo/pds_server.ts'
import { startTestPds, type TestPds } from '../adapters/persistence/atproto/fixtures/index.ts'

export const forumCollection = 'org.example.openonlineforums.forum'
export const talkCollection = 'org.example.openonlineforums.talk'

interface PdsSite {
  readonly pds: TestPds
  readonly origin: string
  restartApp(): Promise<void>
}

export const test = base.extend<{ pdsSite: PdsSite }>({
  async pdsSite({}, use, testInfo) {
    const pds = await startTestPds()
    let server: ViteDevServer | undefined
    try {
      const initial = await startPdsServer(pds, { port: 0, seed: true, cacheDir: testInfo.outputPath('vite-cache') })
      server = initial
      const address = initial.resolvedUrls?.local[0]
      if (!address) throw new Error('No address for the ATproto demo server.')
      const { origin, port } = new URL(address)
      await use({
        pds,
        origin,
        async restartApp() {
          await server?.close()
          server = undefined
          server = await startPdsServer(pds, {
            port: Number(port), seed: false, cacheDir: testInfo.outputPath('vite-restart-cache'),
          })
        },
      })
    } finally {
      try {
        await server?.close()
      } finally {
        await pds.close()
      }
    }
  },
  baseURL: async ({ pdsSite }, use) => {
    await use(pdsSite.origin)
  },
})

export async function readFromPds<T>(pds: TestPds, method: string, query: Record<string, string>): Promise<T> {
  const url = new URL(`/xrpc/com.atproto.repo.${method}`, pds.service)
  url.search = new URLSearchParams({ repo: pds.repoDid, ...query }).toString()
  const response = await fetch(url)
  expect(response.status).toBe(200)
  return response.json()
}
