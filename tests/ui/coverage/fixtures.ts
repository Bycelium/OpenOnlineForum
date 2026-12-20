import type { Page } from '@playwright/test'
import { test as base } from '../../support/demo_api_request.ts'

async function collect(page: Page) {
  const info = base.info()
  if (!info.config.metadata.coverageConfig) return
  const body = await page.evaluate(() => JSON.stringify(Reflect.get(window, '__coverage__')))
  if (!body || body === '{}') throw new Error(`Missing UI coverage for ${page.url()}`)
  await info.attach('ui-coverage', { body, contentType: 'application/json' })
}

export const test = base.extend({
  async context({ context }, use) {
    await use(context)
    await Promise.all(context.pages().map(collect))
  },
})

// Tabs closed by a test are no longer available when the context fixture tears down.
export async function closePage(page: Page) {
  try {
    await collect(page)
  } finally {
    await page.close()
  }
}
