import { expect } from '@playwright/test'
import { closePage } from './coverage/fixtures.ts'
import { signIn } from './forum_updates_fixtures.ts'
import { test } from './isolated_demo.ts'
import {
  clarifyWhatASharedSessionWillCover, editingExample, preparePublishedTalk, revisedEstimatedDurationMinutes,
  revisedPresentationLanguage, revisedTitle, signOutAlice,
} from './walkthrough/clarify_what_a_shared_session_will_cover.ts'

test('Alice corrects her session and Charlie can read the changes at its original link', {
  tag: '@walkthrough',
}, ({ page }, testInfo) => clarifyWhatASharedSessionWillCover(page, testInfo))

test('the edit form preserves a failed draft and a saved edit updates the collapsed row', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  const { talkPath } = await preparePublishedTalk(page, 'Field Methods at Small Sites')
  const edit = page.getByRole('button', { name: 'Edit session', exact: true })
  const title = page.getByRole('textbox', { name: 'Session title' })
  const abstract = page.getByRole('textbox', { name: 'Abstract' })
  const duration = page.getByRole('spinbutton', { name: 'Estimated duration', exact: true })
  const language = page.getByRole('textbox', { name: 'Presentation language', exact: true })
  const save = page.getByRole('button', { name: 'Save changes', exact: true })
  const cancel = page.getByRole('button', { name: 'Cancel', exact: true })
  await edit.press('Enter')
  await expect(title).toBeFocused()
  await title.fill('Comparing sensor calibration\nacross field sites')
  await expect(title).toHaveValue(revisedTitle)
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
  const abstractLeft = await abstract.evaluate(field => field.getBoundingClientRect().left)
  const saveLeft = await save.evaluate(button => button.getBoundingClientRect().left)
  const cancelLeft = await cancel.evaluate(button => button.getBoundingClientRect().left)
  expect(saveLeft).toBe(abstractLeft)
  expect(cancelLeft).toBeGreaterThan(saveLeft)
  await title.press('Tab')
  await expect(abstract).toBeFocused()
  await abstract.press('Tab')
  await expect(duration).toBeFocused()
  await duration.press('Tab')
  await expect(language).toBeFocused()
  await language.press('Tab')
  await expect(save).toBeFocused()
  await save.press('Tab')
  await expect(cancel).toBeFocused()
  await cancel.press('Enter')
  await expect(title).toHaveCount(0)
  await expect(edit).toBeFocused()
  await edit.click()
  await expect(title).toHaveValue(editingExample.title)
  await title.fill(revisedTitle)
  await duration.fill(String(revisedEstimatedDurationMinutes))
  await language.fill(revisedPresentationLanguage)

  await page.route('**/api/forums/*/sessions/*', route => {
    if (route.request().method() === 'PATCH') {
      return route.fulfill({ status: 503, json: { message: 'The session could not be saved. Try again.' } })
    }
    return route.fallback()
  }, { times: 1 })
  await save.click()
  await expect(page.getByRole('alert')).toHaveText('The session could not be saved. Try again.')
  await expect(title).toHaveValue(revisedTitle)
  await expect(duration).toHaveValue(String(revisedEstimatedDurationMinutes))
  await expect(language).toHaveValue(revisedPresentationLanguage)
  await save.click()

  const editedTalk = page.getByRole('article', { name: revisedTitle, exact: true })
  await expect(editedTalk).toBeVisible()
  const author = editedTalk.getByTitle('@alice.example.org', { exact: true }).getByText('Alice', { exact: true })
  await expect(author).toBeVisible()
  expect(await author.evaluate(name => {
    const text = document.createRange()
    text.selectNodeContents(name)
    const tops = Array.from(text.getClientRects(), rect => rect.top)
    return Math.max(...tops) - Math.min(...tops)
  })).toBeLessThanOrEqual(1)
  await editedTalk.getByRole('link', { name: 'Collapse session' }).click()
  const row = page.getByRole('link', { name: revisedTitle, exact: true })
  await expect(row).toBeFocused()
  await expect(row).toHaveAttribute('href', talkPath)
  await row.click()
  await expect(editedTalk).toBeVisible()

  await edit.click()
  await signOutAlice(page)
  await expect(title).toHaveCount(0)
  await expect(editedTalk).toBeVisible()
  await signIn(page, 'bob')
  await expect(editedTalk.getByRole('button', { name: 'Edit session', exact: true })).toHaveCount(0)
})

test('a reader with an older forum list sees the revised title after opening the session', async ({ page, browser }) => {
  const { forumPath, talkPath } = await preparePublishedTalk(page, 'Field Methods for Visiting Researchers')
  const reader = await browser.newPage({ baseURL: new URL(page.url()).origin })
  try {
    await reader.goto(forumPath)
    const originalRow = reader.getByRole('link', { name: editingExample.title, exact: true })
    await expect(originalRow).toBeVisible()

    await page.getByRole('button', { name: 'Edit session', exact: true }).click()
    await page.getByRole('textbox', { name: 'Session title' }).fill(revisedTitle)
    await page.getByRole('button', { name: 'Save changes', exact: true }).click()
    await expect(page.getByRole('article', { name: revisedTitle, exact: true })).toBeVisible()

    await originalRow.click()
    const session = reader.getByRole('article', { name: revisedTitle, exact: true })
    await expect(session).toBeVisible()
    await expect(reader).toHaveTitle(`${revisedTitle} | Open Online Forums`)
    await session.getByRole('link', { name: 'Collapse session' }).click()
    await expect(reader.getByRole('link', { name: revisedTitle, exact: true })).toHaveAttribute('href', talkPath)
  } finally {
    await closePage(reader)
  }
})
