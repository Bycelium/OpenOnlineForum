import { expect } from '@playwright/test'
import { test } from './coverage/fixtures.ts'

test('directory navigation keeps the header and shows the forum while its sessions load', async ({ page }) => {
  await page.clock.install()
  await page.goto('/')
  const forum = page.getByRole('link', { name: 'Mapping the Ocean Floor', exact: true })
  await expect(forum).toBeVisible()
  await page.getByRole('banner').evaluate(element => { Reflect.set(window, 'originalHeader', element) })
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100))

  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  const requests: string[] = []
  page.on('request', request => {
    if (request.resourceType() === 'document' || new URL(request.url()).pathname.startsWith('/api/forums')) requests.push(request.url())
  })
  await page.route('**/api/forums/*/sessions', async route => {
    await gate
    await route.continue().catch(() => {})
  })
  try {
    await forum.click()
    await expect(page).toHaveURL('/mapping-the-ocean-floor')
    await expect(page.getByText('How researchers chart the seafloor and share bathymetric data.')).toBeVisible({ timeout: 1000 })
    await expect(page.getByRole('heading', { name: 'Sessions' })).toBeVisible({ timeout: 1000 })
    await expect(page.getByText('Opening the forum…')).toHaveCount(0)
    await expect(page.locator('.loading-skeleton')).toHaveCount(0)
    await page.clock.fastForward(199)
    await expect(page.locator('.loading-skeleton')).toHaveCount(0)
    await page.clock.fastForward(1)
    await expect(page.locator('.loading-skeleton[aria-hidden="true"]')).toBeVisible()
    expect(await page.getByRole('banner').evaluate(element => element === Reflect.get(window, 'originalHeader'))).toBe(true)
    expect(requests.filter(url => new URL(url).pathname.endsWith('/sessions'))).toHaveLength(1)
    expect(requests.filter(url => new URL(url).pathname === '/api/forums')).toHaveLength(0)
    expect(requests.filter(url => new URL(url).pathname === '/mapping-the-ocean-floor')).toHaveLength(0)
    release()
    await expect(page.getByRole('link', { name: 'What a sonar pass can miss', exact: true })).toBeVisible()
  } finally {
    release()
  }
})

test('a late session response cannot replace the directory after Back, and history restores focus and place', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 260 })
  await page.goto('/')
  const forum = page.getByRole('link', { name: 'Mapping the Ocean Floor', exact: true })
  await forum.focus()
  await forum.scrollIntoViewIfNeeded()
  const previousScroll = await page.evaluate(() => window.scrollY)
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  let settled!: () => void
  const oldRequestSettled = new Promise<void>(resolve => { settled = resolve })
  await page.route('**/api/forums/*/sessions', async route => {
    try {
      const response = await route.fetch()
      await gate
      await route.fulfill({ response }).catch(() => {})
    } catch {
      // A navigation may cancel the held request.
    } finally {
      settled()
    }
  })
  try {
    await forum.click()
    await expect(page).toHaveURL('/mapping-the-ocean-floor')
    await expect(page.getByRole('heading', { name: 'Sessions' })).toBeVisible()
    await page.goBack()
    await expect(page).toHaveURL('/')
    await expect(forum).toBeFocused()
    expect(Math.abs(await page.evaluate(() => window.scrollY) - previousScroll)).toBeLessThanOrEqual(2)
    release()
    await oldRequestSettled
    await expect(page.getByRole('heading', { name: 'Forums' })).toBeVisible()
    await expect(page).toHaveURL('/')
    await page.goForward()
    await expect(page).toHaveURL('/mapping-the-ocean-floor')
    await expect(page.getByRole('link', { name: 'What a sonar pass can miss', exact: true })).toBeVisible()
  } finally {
    release()
  }
})

test('a failed session list keeps the forum visible and can be retried', async ({ page }) => {
  await page.goto('/')
  let requests = 0
  await page.route('**/api/forums/*/sessions', route => {
    requests++
    return requests === 1 ? route.fulfill({ status: 503, json: { message: 'Unavailable' } }) : route.continue()
  })
  await page.getByRole('link', { name: 'Mapping the Ocean Floor', exact: true }).click()
  await expect(page.getByText('How researchers chart the seafloor and share bathymetric data.')).toBeVisible()
  await expect(page.getByRole('alert')).toBeVisible()
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('link', { name: 'What a sonar pass can miss', exact: true })).toBeVisible()
  expect(requests).toBe(2)
})

test('the site header returns to the directory without a document reload', async ({ page }) => {
  await page.goto('/')
  const header = page.getByRole('banner')
  await header.evaluate(element => { Reflect.set(window, 'originalHeader', element) })
  await page.getByRole('link', { name: 'Mapping the Ocean Floor', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Sessions' })).toBeVisible()
  let documents = 0
  page.on('request', request => { if (request.resourceType() === 'document') documents++ })
  await header.getByRole('link', { name: 'Open Online Forums' }).click()
  await expect(page).toHaveURL('/')
  await expect(page.getByRole('heading', { name: 'Forums' })).toBeVisible()
  expect(documents).toBe(0)
  expect(await header.evaluate(element => element === Reflect.get(window, 'originalHeader'))).toBe(true)
})

test('inline details keep their title visible and delay their placeholder', async ({ page }) => {
  await page.clock.install()
  await page.goto('/mapping-the-ocean-floor')
  const summary = page.getByRole('link', { name: 'What a sonar pass can miss', exact: true })
  await expect(summary).toBeVisible()
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100))
  let release!: () => void
  const gate = new Promise<void>(resolve => { release = resolve })
  await page.route('**/api/forums/*/sessions/*', async route => {
    await gate
    await route.continue().catch(() => {})
  })
  try {
    await summary.click()
    const article = page.getByRole('article', { name: 'What a sonar pass can miss' })
    await expect(article.getByRole('heading', { name: 'What a sonar pass can miss' })).toBeVisible()
    await expect(article.getByRole('status')).toBeAttached()
    await expect(article.locator('.loading-skeleton')).toHaveCount(0)
    await page.clock.fastForward(199)
    await expect(article.locator('.loading-skeleton')).toHaveCount(0)
    await page.clock.fastForward(1)
    await expect(article.locator('.loading-skeleton[aria-hidden="true"]')).toBeVisible()
    release()
    await expect(article.getByText(/narrow gaps between survey lines/)).toBeVisible()
  } finally {
    release()
  }
})

test('a direct session link opens its matching inline details', async ({ page }) => {
  await page.goto('/mapping-the-ocean-floor/what-a-sonar-pass-can-miss')
  const article = page.getByRole('article', { name: 'What a sonar pass can miss' })
  await expect(article.getByText(/narrow gaps between survey lines/)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sessions' })).toBeVisible()
})

for (const path of ['/', '/mapping-the-ocean-floor']) {
  test(`a slow direct load of ${path} shows delayed accessible placeholders`, async ({ page }) => {
    await page.clock.install()
    await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100))
    let release!: () => void
    const gate = new Promise<void>(resolve => { release = resolve })
    await page.route(url => url.pathname === '/api/forums', async route => {
      await gate
      await route.continue().catch(() => {})
    })
    try {
      await page.goto(path)
      await expect(page.getByRole('banner')).toBeVisible()
      await expect(page.getByRole('status')).toBeAttached()
      if (path === '/') await expect(page.getByRole('heading', { name: 'Forums' })).toBeVisible()
      await expect(page.locator('.loading-skeleton')).toHaveCount(0)
      await page.clock.fastForward(199)
      await expect(page.locator('.loading-skeleton')).toHaveCount(0)
      await page.clock.fastForward(1)
      await expect(page.locator('.loading-skeleton[aria-hidden="true"]').first()).toBeVisible()
      release()
      if (path === '/') await expect(page.getByRole('link', { name: 'Mapping the Ocean Floor', exact: true })).toBeVisible()
      else await expect(page.getByRole('heading', { name: 'Sessions' })).toBeVisible()
    } finally {
      release()
    }
  })
}
