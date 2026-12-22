import { expect, type Locator, type Page, type TestInfo } from '@playwright/test'
import { captureWalkthrough } from './capture.ts'

export const oceanForumPath = '/mapping-the-ocean-floor'
export const sonarTalkPath = `${oceanForumPath}/what-a-sonar-pass-can-miss`
export const sonarTitle = 'What a sonar pass can miss'
export const bobTitle = 'A shared bathymetry map for a changing shoreline'
export const markInterestLabel = "I'm interested"
export const removeInterestLabel = "I'm not interested anymore"
export const publicInterestNotice = 'Your interest is public on ATproto'
export const authorInterestLabel = 'My interest as author'
export const authorInterestError = 'You cannot remove your own interest as author of this session'

export async function expectConsistentSessionTitles(heading: Locator, collapsedTitle: Locator, defaultSize: number) {
  const typography = (title: Locator) => title.evaluate(element => {
    const { fontSize, fontWeight, lineHeight, letterSpacing } = getComputedStyle(element)
    return { fontSize, fontWeight, lineHeight, letterSpacing }
  })
  const [expanded, collapsed] = await Promise.all([typography(heading), typography(collapsedTitle)])
  expect(expanded.fontSize).toBe(`${defaultSize}px`)
  expect(expanded).toEqual(collapsed)
}

export async function sonarRowPositions(session: Locator, hasInterestButton = false) {
  const fields = {
    title: session.getByText(sonarTitle, { exact: true }),
    format: session.getByText('Talk', { exact: true }),
    author: session.getByTitle('@alice.example.org', { exact: true }).getByText('Alice', { exact: true }),
    avatar: session.getByTitle('@alice.example.org', { exact: true }).locator('img'),
    date: session.locator('time'),
    count: session.getByLabel('1 interested', { exact: true }),
    ...(hasInterestButton ? { hand: session.getByRole('button', { name: markInterestLabel, exact: true }) } : {}),
  }
  return Promise.all(Object.entries(fields).map(async ([field, locator]) => {
    const { x, y } = await locator.evaluate(node => {
      const row = node.closest('li')
      if (!row) throw new Error('Session details must belong to the session list row.')
      const item = row.getBoundingClientRect()
      const element = node.getBoundingClientRect()
      return { x: element.left - item.left, y: element.top - item.top }
    })
    return { field, x, y }
  }))
}

export function expectSameSessionRowPositions(
  before: Awaited<ReturnType<typeof sonarRowPositions>>,
  after: Awaited<ReturnType<typeof sonarRowPositions>>,
) {
  for (const [index, field] of before.entries()) {
    expect(after[index].field).toBe(field.field)
    expect(Math.abs(after[index].x - field.x), `${field.field} horizontal position`).toBeLessThanOrEqual(1)
    expect(Math.abs(after[index].y - field.y), `${field.field} vertical position`).toBeLessThanOrEqual(1)
  }
}

async function expectInterestButton(button: Locator, talk: Locator) {
  await expect(button).toHaveAccessibleDescription(publicInterestNotice)
  await expect(talk.getByText(publicInterestNotice, { exact: true })).toBeHidden()
  const icon = button.locator('svg')
  await expect(icon).toBeVisible()
  await expect.poll(() => icon.evaluate(svg => {
    const { width, height } = svg.getBoundingClientRect()
    return Math.min(width, height)
  })).toBeGreaterThanOrEqual(26)
}

async function expectInterestTooltip(page: Page, talk: Locator, button: Locator, label: string) {
  const tooltip = talk.getByRole('tooltip')
  await button.hover()
  await expect(tooltip).toHaveText(label)
  await page.mouse.move(0, 0)
  await expect(tooltip).toBeHidden()
  await talk.getByRole('link', { name: 'Collapse session', exact: true }).focus()
  await page.keyboard.press('Tab')
  await expect(button).toBeFocused()
  await expect(tooltip).toHaveText(label)
}

export async function findTheSessionsIWantToAttend(
  page: Page,
  testInfo: TestInfo,
  hooks: { afterMark?: () => Promise<void>; afterRemove?: () => Promise<void> } = {},
) {
  await page.goto('/')
  await page.getByRole('link', { name: 'Mapping the Ocean Floor', exact: true }).click()
  const row = page.getByRole('link', { name: sonarTitle, exact: true })
  await expect(row).toHaveAttribute('href', sonarTalkPath)
  await expect(row).toHaveAccessibleDescription(/Published by Alice \(@alice\.example\.org\)/)
  const collapsedRow = row.locator('xpath=ancestor::li[1]')
  await expect(collapsedRow.getByLabel('1 interested', { exact: true })).toBeVisible()
  await expect(collapsedRow.getByRole('button', { name: 'Share', exact: true })).toHaveCount(0)
  const collapsedPositions = await sonarRowPositions(collapsedRow, true)
  await row.click()
  const talk = page.getByRole('article', { name: sonarTitle, exact: true })
  const mark = talk.getByRole('button', { name: markInterestLabel, exact: true })
  const remove = talk.getByRole('button', { name: removeInterestLabel, exact: true })
  await expect(talk.getByLabel('1 interested', { exact: true })).toBeVisible()
  const heading = talk.getByRole('heading', { name: sonarTitle, exact: true })
  const collapsedTitle = page.getByRole('link', { name: bobTitle, exact: true }).getByText(bobTitle, { exact: true })
  await expectConsistentSessionTitles(heading, collapsedTitle, 20)
  await expect(talk.getByRole('button', { name: 'Share', exact: true })).toBeVisible()
  expectSameSessionRowPositions(collapsedPositions, await sonarRowPositions(talk, true))
  const midline = (element: Locator) => element.evaluate(node => {
    const { top, height } = node.getBoundingClientRect()
    return top + height / 2
  })
  const [headingCenter, markCenter] = await Promise.all([midline(heading), midline(mark)])
  expect(Math.abs(headingCenter - markCenter)).toBeLessThanOrEqual(4)
  await expectInterestButton(mark, talk)
  await expectInterestTooltip(page, talk, mark, markInterestLabel)
  const avatar = talk.getByTitle('@alice.example.org', { exact: true }).locator('img')
  await expect.poll(() => avatar.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
  await captureWalkthrough(page, 'open_session', testInfo)

  await mark.press('Enter')
  await expect(page.getByText(publicInterestNotice, { exact: true })).toBeVisible()
  await captureWalkthrough(page, 'sign_in_for_interest', testInfo)
  await page.getByRole('button', { name: 'Bob @bob.example.org', exact: true }).click()
  await expect(page).toHaveURL(sonarTalkPath)
  await expectInterestButton(remove, talk)
  await expect(talk.getByLabel('2 interested', { exact: true })).toBeVisible()
  await expectInterestTooltip(page, talk, remove, removeInterestLabel)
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

  await page.getByRole('button', { name: authorInterestLabel, exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText(authorInterestError)
  await expect(page.getByRole('link', { name: bobTitle, exact: true })).toBeVisible()
  await captureWalkthrough(page, 'author_interest_error', testInfo, { fullViewport: true })
  await hooks.afterRemove?.()
}
