import { defineConfig } from '@playwright/test'
import { origin, webServer } from './playwright.config.ts'

export default defineConfig({
  testDir: './tests/adapters/http',
  use: { baseURL: origin },
  webServer,
})
