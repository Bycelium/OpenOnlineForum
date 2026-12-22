import { expect, type Page, type TestInfo } from '@playwright/test'
import { captureWalkthrough } from './capture.ts'

export const oceanForumPath = '/mapping-the-ocean-floor'
export const sonarTalkPath = `${oceanForumPath}/what-a-sonar-pass-can-miss`
export const sonarTitle = 'What a sonar pass can miss'
export const bobTitle = 'A shared bathymetry map for a changing shoreline'

export async function findTheSessionsIWantToAttend(
  page: Page,
  testInfo: TestInfo,
  hooks: { afterMark?: () => Promise<void>; afterRemove?: () => Promise<void> } = {},
) {
  await page.goto('/')
  await page.getByRole('link', { name: 'Mapping the Ocean Floor', exact: true }).click()
  const row = page.getByRole('link', { name: sonarTitle, exact: true })
  await expect(row).toHaveAttribute('href', sonarTalkPath)
  await expect(row.getByLabel('1 interested', { exact: true })).toBeVisible()
  await row.click()
  const talk = page.getByRole('article', { name: sonarTitle, exact: true })
  const mark = talk.getByRole('button', { name: 'Mark interest', exact: true })
  const remove = talk.getByRole('button', { name: 'Remove interest', exact: true })
  await expect(talk.getByText('Your interest is public on ATproto')).toBeVisible()
  await expect(talk.getByLabel('1 interested', { exact: true })).toBeVisible()
  await mark.hover()
  await expect(talk.getByRole('tooltip')).toHaveText('Mark interest')
  await page.mouse.move(0, 0)
  await talk.getByRole('heading', { name: sonarTitle }).focus()
  await page.keyboard.press('Tab')
  await expect(mark).toBeFocused()
  await expect(talk.getByRole('tooltip')).toBeVisible()
  await captureWalkthrough(page, 'open_session', testInfo)

  await mark.press('Enter')
  await expect(page.getByText('Your interest is public on ATproto')).toBeVisible()
  await page.getByRole('button', { name: 'Bob @bob.example.org', exact: true }).click()
  await expect(page).toHaveURL(sonarTalkPath)
  await expect(remove).toBeVisible()
  await expect(talk.getByLabel('2 interested', { exact: true })).toBeVisible()
  await captureWalkthrough(page, 'mark_interest', testInfo)
  await hooks.afterMark?.()
  await expect(remove).toBeVisible()
  await expect(talk.getByLabel('2 interested', { exact: true })).toBeVisible()

  const myInterests = page.getByRole('link', { name: 'My interests', exact: true })
  await myInterests.click()
  await expect(myInterests).toHaveAttribute('aria-current', 'true')
  await expect(page).toHaveURL(`${sonarTalkPath}?interests=mine`)
  await expect(page.getByRole('link', { name: bobTitle, exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: /^Comparing multibeam surveys/ })).toHaveCount(0)
  await captureWalkthrough(page, 'my_interests', testInfo)

  await remove.click()
  await expect(page).toHaveURL(`${oceanForumPath}?interests=mine`)
  await expect(myInterests).toBeFocused()
  await expect(page.getByRole('article', { name: sonarTitle, exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: sonarTitle, exact: true })).toHaveCount(0)
  await expect(page.getByRole('link', { name: bobTitle, exact: true })).toBeVisible()
  await captureWalkthrough(page, 'remove_interest', testInfo)
  await hooks.afterRemove?.()
}
