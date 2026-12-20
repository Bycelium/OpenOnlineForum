import { join } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

export const origin = 'http://127.0.0.1:5174'
export const webServer = {
  command: 'pnpm dev --host 127.0.0.1 --port 5174 --strictPort',
  cwd: import.meta.dirname,
  url: origin,
}

export default defineConfig({
  testDir: join(import.meta.dirname, 'tests/ui'),
  use: {
    ...devices['Desktop Chrome'],
    baseURL: origin,
  },
  webServer,
})
