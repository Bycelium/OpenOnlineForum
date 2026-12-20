import { defineConfig, devices } from '@playwright/test'

export const origin = 'http://127.0.0.1:5174'
export const webServer = {
  command: 'pnpm dev --host 127.0.0.1 --port 5174 --strictPort',
  url: origin,
}

export default defineConfig({
  testDir: './tests/ui',
  use: {
    ...devices['Desktop Chrome'],
    baseURL: origin,
  },
  webServer,
})
