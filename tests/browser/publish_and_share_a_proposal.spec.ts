import { expect, test } from '@playwright/test'
import { captureWalkthrough } from './walkthrough/capture.ts'

const forumName = 'Forum to Rethink Scientific Incentives'
const title = 'Who gets credit for replication?'
const abstract = 'We will compare how journals and funders recognize replication work.'
const credits = 'Alice Nguyen and Mina Jones'
const clipboardPermissions = ['clipboard-read', 'clipboard-write']

test('Alice sends a proposal link that Bob can open and copy while signed out', {
  tag: '@walkthrough',
}, async ({ browser, baseURL, page: alice }, testInfo) => {
  await alice.context().grantPermissions(clipboardPermissions)
  await alice.goto('/')
  const signIn = alice.getByRole('button', { name: 'Sign in as Alice' })
  await signIn.waitFor()
  await captureWalkthrough(alice, 'sign_in', testInfo)
  await signIn.click()
  await alice.getByLabel('Forum name').fill(forumName)
  await alice.getByLabel('Founding description (optional)').fill('A place to discuss how incentives shape scientific research.')
  await captureWalkthrough(alice, 'create_forum', testInfo)
  await alice.getByRole('button', { name: 'Create forum' }).click()

  await expect(alice.getByText(forumName, { exact: true })).toBeVisible()
  await alice.getByLabel('Session title').fill(title)
  await alice.getByRole('radio', { name: 'Workshop' }).check()
  await alice.getByLabel('Abstract').fill(abstract)
  await alice.getByLabel('Speaker credits (optional)').fill(credits)
  await captureWalkthrough(alice, 'propose_session', testInfo)
  await alice.getByRole('button', { name: 'Publish proposal' }).click()

  await expect(alice.getByRole('heading', { name: title })).toBeVisible()
  await alice.getByRole('button', { name: 'Copy link' }).click()
  await expect.poll(() => alice.evaluate(() => navigator.clipboard.readText())).toBe(alice.url())
  const link = await alice.evaluate(() => navigator.clipboard.readText())
  expect(new URL(link).pathname).toMatch(/^\/forums\/[^/]+\/proposals\/[^/]+$/)

  const bobContext = await browser.newContext({
    baseURL,
    permissions: clipboardPermissions,
    viewport: alice.viewportSize(),
  })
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
    await captureWalkthrough(bob, 'read_proposal', testInfo)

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
