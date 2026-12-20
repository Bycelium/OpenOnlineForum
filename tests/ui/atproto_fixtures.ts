import type { Page } from '@playwright/test'
import { startAuthenticationSite } from '../support/atproto_site.ts'
import { test as base } from './coverage/fixtures.ts'
import { instrumentUi } from './coverage/vite.config.ts'

type AuthenticationSite = Awaited<ReturnType<typeof startAuthenticationSite>>

export const test = base.extend<{ authenticationSite: AuthenticationSite }>({
  async authenticationSite({}, use, testInfo) {
    const plugin = testInfo.config.metadata.coverageConfig ? instrumentUi() : undefined
    const site = await startAuthenticationSite(plugin)
    try {
      await use(site)
    } finally {
      await site.close()
    }
  },
})

export async function completeAtProvider(page: Page, authorizationUrl: string, destination: string) {
  await page.route(authorizationUrl, route => route.fulfill({
    contentType: 'text/html',
    body: `<a href="${destination.replaceAll('&', '&amp;')}">Return to forum</a>`,
  }))
  await page.goto(authorizationUrl)
  await page.getByRole('link', { name: 'Return to forum' }).click()
}
