import { defineConfig } from '@playwright/test'
import config, { webServer } from './playwright.config.ts'

const coverageConfig = 'tests/ui/coverage/vite.config.ts'

export default defineConfig({
  ...config,
  metadata: { coverageConfig },
  reporter: [['list'], ['./tests/ui/coverage/report.ts']],
  webServer: { ...webServer, command: `${webServer.command} --config ${coverageConfig}` },
})
