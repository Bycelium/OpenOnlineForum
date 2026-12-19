import { defineConfig } from '@playwright/test'
import config from './playwright.config.ts'

export default defineConfig(config, {
  grep: /(?:^| )@walkthrough(?:$| )/,
  metadata: { captureWalkthrough: true },
  outputDir: './test-results/walkthrough',
  reporter: [['list'], ['./tests/browser/walkthrough/publish.ts']],
  use: {
    viewport: { width: 1280, height: 800 },
    // Partial rasterization can vary the antialiasing of recently edited controls.
    launchOptions: { args: ['--disable-partial-raster'] },
  },
})
