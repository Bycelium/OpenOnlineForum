import { defineConfig } from '@playwright/test'
import config, { webServer } from './playwright.config.ts'

const coverageConfig = 'tests/e2e/coverage/vite.config.ts'

export default defineConfig({
  ...config,
  metadata: { coverageConfig },
  reporter: [['list'], ['./tests/e2e/coverage/report.ts']],
  webServer: { ...webServer, command: `${webServer.command} --config ${coverageConfig}` },
})
