import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  outputDir: '../test-results/e2e',
  use: { ...devices['Desktop Chrome'] },
})
