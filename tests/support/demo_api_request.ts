import { test as base, type APIRequest } from '@playwright/test'

export function demoApiRequest(api: APIRequest, baseURL: string | undefined) {
  if (!baseURL) throw new Error('Set the demo URL before creating API requests.')
  return api.newContext({ baseURL, extraHTTPHeaders: { Origin: new URL(baseURL).origin } })
}

export const test = base.extend({
  async request({ playwright, baseURL }, use) {
    const request = await demoApiRequest(playwright.request, baseURL)
    try {
      await use(request)
    } finally {
      await request.dispose()
    }
  },
})
