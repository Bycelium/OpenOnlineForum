import { expect, test } from '@playwright/test'

const forumName = 'Forum for Aligned Scientific Incentives'
const title = 'Who gets credit for replication?'
const abstract = 'We will compare how journals and funders recognize replication work.'
const credits = 'Alice Nguyen and Mina Jones'
const clipboardPermissions = ['clipboard-read', 'clipboard-write']

test('Alice sends a proposal link that Bob can open and copy while signed out', async ({ browser, baseURL, page: alice }) => {
  await alice.context().grantPermissions(clipboardPermissions)
  await alice.goto('/')
  await alice.getByRole('button', { name: 'Sign in as Alice' }).click()
  await alice.getByLabel('Forum name').fill(forumName)
  await alice.getByLabel('Founding description (optional)').fill('A place to discuss how incentives shape scientific research.')
  await alice.getByRole('button', { name: 'Create forum' }).click()

  await expect(alice.getByText(forumName, { exact: true })).toBeVisible()
  await alice.getByLabel('Session title').fill(title)
  await alice.getByRole('radio', { name: 'Workshop' }).check()
  await alice.getByLabel('Abstract').fill(abstract)
  await alice.getByLabel('Speaker credits (optional)').fill(credits)
  await alice.getByRole('button', { name: 'Publish proposal' }).click()

  await expect(alice.getByRole('heading', { name: title })).toBeVisible()
  await alice.getByRole('button', { name: 'Copy link' }).click()
  await expect.poll(() => alice.evaluate(() => navigator.clipboard.readText())).toBe(alice.url())
  const link = await alice.evaluate(() => navigator.clipboard.readText())
  expect(new URL(link).pathname).toMatch(/^\/forums\/[^/]+\/proposals\/[^/]+$/)

  const bobContext = await browser.newContext({ baseURL, permissions: clipboardPermissions })
  try {
    const bob = await bobContext.newPage()
    await bob.goto(link)
    expect(await (await bob.request.get('/api/session')).json()).toBeNull()
    await expect(bob.getByRole('heading', { name: title })).toBeVisible()
    await expect(bob.getByText(forumName, { exact: true })).toBeVisible()
    await expect(bob.getByText('Workshop', { exact: true })).toBeVisible()
    await expect(bob.getByText('@alice.example.org', { exact: true })).toBeVisible()
    await expect(bob.getByText(abstract, { exact: true })).toBeVisible()
    await expect(bob.getByText(credits, { exact: true })).toBeVisible()

    await bob.evaluate(() => navigator.clipboard.writeText(''))
    await bob.getByRole('button', { name: 'Copy link' }).click()
    await expect.poll(() => bob.evaluate(() => navigator.clipboard.readText())).toBe(link)
  } finally {
    await bobContext.close()
  }
})

test('missing proposals and malformed public links explain that the proposal cannot open', async ({ page }) => {
  for (const path of [
    '/forums/missing/proposals/missing',
    '/forums/missing/proposals/',
    '/forums/missing/proposals/missing/extra',
  ]) {
    await page.goto(path)

    await expect(page.getByRole('heading', { name: 'Proposal unavailable' })).toBeVisible()
    await expect(page.getByText('This proposal could not be opened.', { exact: false })).toBeVisible()
  }
})
