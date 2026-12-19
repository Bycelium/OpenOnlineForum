import { defineConfig, devices } from '@playwright/test'

const origin = 'http://127.0.0.1:5174'

export default defineConfig({
  testDir: './tests/browser',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: origin,
  },
  webServer: {
    command: 'pnpm dev --host 127.0.0.1 --port 5174 --strictPort',
    url: origin,
  },
})
