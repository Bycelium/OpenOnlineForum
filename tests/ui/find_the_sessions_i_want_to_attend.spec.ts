import { expect, type Locator } from '@playwright/test'
import { signIn } from './forum_updates_fixtures.ts'
import { test } from './isolated_demo.ts'
import { preparePublishedTalk, signOutAlice } from './walkthrough/clarify_what_a_shared_session_will_cover.ts'
import {
  authorInterestError, authorInterestLabel, bobTitle, expectConsistentSessionTitles, expectSameSessionRowPositions, findTheSessionsIWantToAttend,
  markInterestLabel, oceanForumPath, publicInterestNotice, removeInterestLabel, sonarRowPositions, sonarTalkPath, sonarTitle,
} from './walkthrough/find_the_sessions_i_want_to_attend.ts'

test('Bob marks interest, finds his talks, and removes his bookmark', {
  tag: '@walkthrough',
}, ({ page }, testInfo) => findTheSessionsIWantToAttend(page, testInfo))

test('distinct author handles follow the name only when both fit', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 740 })
  await page.goto(oceanForumPath)
  const authors = [
    { title: sonarTitle, name: 'Alice', handle: '@alice.example.org' },
    { title: bobTitle, name: 'Bob', handle: '@bob.example.org' },
  ]
  const bylines = authors.map(({ title, name, handle }) => {
    const row = page.getByRole('link', { name: title, exact: true })
    const byline = row.getByTitle(handle, { exact: true })
    return {
      name: byline.getByText(name, { exact: true }),
      handle: byline.locator('.session-author-handle'),
      publishedHandle: handle,
    }
  })
  const visibleParts = (text: Locator) => text.evaluate(node => {
    const parent = node.parentElement!.getBoundingClientRect()
    const range = document.createRange()
    range.selectNodeContents(node)
    const bounds = range.getBoundingClientRect()
    return {
      fullyFits: bounds.left >= parent.left - 1 && bounds.right <= parent.right + 1
        && bounds.top >= parent.top - 1 && bounds.bottom <= parent.bottom + 1,
      belowLine: bounds.top >= parent.bottom,
    }
  })

  for (const { name, handle, publishedHandle } of bylines) {
    await expect(handle).toHaveText(publishedHandle)
    expect((await visibleParts(name)).fullyFits).toBe(true)
    expect((await visibleParts(handle)).fullyFits).toBe(true)
  }

  await page.setViewportSize({ width: 390, height: 740 })
  for (const { name, handle } of bylines) {
    expect((await visibleParts(name)).fullyFits).toBe(true)
    expect((await visibleParts(handle)).belowLine).toBe(true)
  }
})

test('session keyboard focus underlines the title', async ({ page }) => {
  await page.goto(oceanForumPath)
  const collapsed = page.getByRole('link', { name: sonarTitle, exact: true })
  const talk = page.getByRole('article', { name: sonarTitle, exact: true })
  const collapse = talk.getByRole('link', { name: 'Collapse session', exact: true })

  await collapsed.focus()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(collapsed).toBeFocused()
  await expect(collapsed).toHaveCSS('outline-style', 'none')
  await expect(collapsed.locator('.session-summary-title')).toHaveCSS('text-decoration-line', 'underline')

  await collapsed.press('Enter')
  await expect(page).toHaveURL(sonarTalkPath)
  await expect(collapse).toBeFocused()
  await expect(collapse).toHaveCSS('outline-style', 'none')
  await expect(talk).toHaveCSS('outline-style', 'none')
  const title = talk.getByRole('heading', { name: sonarTitle, exact: true })
  await expect(title).toHaveCSS('text-decoration-line', 'underline')

  await page.goto(sonarTalkPath)
  await expect(talk).toHaveCSS('outline-style', 'none')
  await expect(title).toHaveCSS('text-decoration-line', 'none')
})

test('Alice can tell her own talks apart from a removable bookmark', async ({ page }) => {
  await page.goto(oceanForumPath)
  await signIn(page, 'alice')
  const latestAliceTitle = 'Comparing multibeam surveys when two ships map the same stretch of seafloor'
  const sessions = page.getByRole('region', { name: 'Sessions', exact: true })
  const rows = sessions.getByRole('listitem')
  const bobLink = sessions.getByRole('link', { name: bobTitle, exact: true })
  const bobRow = bobLink.locator('xpath=ancestor::li[1]')
  const writes: string[] = []
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith('/bookmark')) writes.push(request.url())
  })

  await expect(rows).toContainText([latestAliceTitle, bobTitle, sonarTitle, 'Add a session'])
  const markBob = bobRow.getByRole('button', { name: markInterestLabel, exact: true })
  await markBob.click()
  const removeBob = bobRow.getByRole('button', { name: removeInterestLabel, exact: true })
  await expect(removeBob.locator('svg path').first()).not.toHaveCSS('fill', 'none')
  await expect(bobRow.getByLabel('2 interested', { exact: true })).toBeVisible()
  const myInterests = sessions.getByRole('link', { name: 'My interests', exact: true })
  await myInterests.click()
  await expect(rows).toContainText([latestAliceTitle, bobTitle, sonarTitle, 'Add a session'])
  await expect(sessions.getByRole('button', { name: removeInterestLabel, exact: true })).toHaveCount(1)

  const authorHands = sessions.getByRole('button', { name: authorInterestLabel, exact: true })
  await expect(authorHands).toHaveCount(2)
  const selectedColor = await removeBob.locator('svg').evaluate(svg => getComputedStyle(svg).color)
  for (const hand of await authorHands.all()) {
    await expect(hand).toBeEnabled()
    await expect(hand.locator('svg path').first()).not.toHaveCSS('fill', 'none')
    await expect(hand.locator('svg')).toHaveCSS('color', selectedColor)
  }

  const ownLink = sessions.getByRole('link', { name: sonarTitle, exact: true })
  const ownRow = ownLink.locator('xpath=ancestor::li[1]')
  const authorHand = ownRow.getByRole('button', { name: authorInterestLabel, exact: true })
  const alert = page.getByRole('alert')
  await authorHand.hover()
  await expect(ownRow.getByRole('tooltip')).toHaveCount(0)
  await expect(alert).toHaveCount(0)
  await ownLink.focus()
  await page.keyboard.press('Tab')
  await expect(authorHand).toBeFocused()
  await expect(ownRow.getByRole('tooltip')).toHaveCount(0)
  await expect(alert).toHaveCount(0)

  await page.clock.install()
  await authorHand.press('Enter')
  await expect(alert).toHaveText(authorInterestError)
  await expect(authorHand).toBeFocused()
  expect(await alert.evaluate(element => {
    const { bottom, right } = element.getBoundingClientRect()
    return right > innerWidth * .75 && bottom > innerHeight * .85
  })).toBe(true)
  await authorHand.press('Escape')
  await expect(alert).toBeHidden()

  const startsShake = await authorHand.evaluate((button: HTMLButtonElement) => {
    button.click()
    return (button.querySelector('svg')?.getAnimations().length ?? 0) > 0
  })
  expect(startsShake).toBe(true)
  await expect(alert).toHaveText(authorInterestError)
  await page.getByRole('button', { name: 'Dismiss error', exact: true }).click()
  await expect(alert).toBeHidden()

  await authorHand.press('Space')
  await expect(alert).toHaveCount(1)
  await page.clock.fastForward(4000)
  await authorHand.press('Space')
  await page.clock.fastForward(2500)
  await expect(alert).toHaveCount(1)
  await expect(alert).toHaveText(authorInterestError)
  await page.clock.fastForward(4000)
  await expect(alert).toBeHidden()

  await expect(page).toHaveURL(`${oceanForumPath}?interests=mine`)
  await expect(rows).toContainText([latestAliceTitle, bobTitle, sonarTitle, 'Add a session'])
  await expect(ownRow.getByLabel('1 interested', { exact: true })).toBeVisible()
  expect(writes).toHaveLength(1)

  await removeBob.click()
  await expect(bobLink).toHaveCount(0)
  await expect(rows).toContainText([latestAliceTitle, sonarTitle, 'Add a session'])
  expect(writes).toHaveLength(2)
  await myInterests.click()
  await expect(bobRow.getByLabel('1 interested', { exact: true })).toBeVisible()
})

test.describe('touch', () => {
  test.use({ hasTouch: true, reducedMotion: 'reduce', viewport: { width: 360, height: 740 } })

  test('an author can tap the hand with reduced motion', async ({ page }) => {
    await page.goto(sonarTalkPath)
    await signIn(page, 'alice')
    const talk = page.getByRole('article', { name: sonarTitle, exact: true })
    const authorHand = talk.getByRole('button', { name: authorInterestLabel, exact: true })
    await authorHand.tap()
    expect(await authorHand.locator('svg').evaluate(svg => svg.getAnimations().length)).toBe(0)
    const alert = page.getByRole('alert')
    await expect(alert).toHaveText(authorInterestError)
    await expect(talk.getByLabel('1 interested', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Dismiss error', exact: true }).tap()
    await expect(alert).toBeHidden()
    await expect(page).toHaveURL(sonarTalkPath)
  })
})

test('a direct filtered link and history respect the active account', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto(sonarTalkPath)
  await signIn(page, 'alice')
  const talk = page.getByRole('article', { name: sonarTitle, exact: true })
  await expect(talk.getByLabel('1 interested', { exact: true })).toBeVisible()
  await expect(talk.getByRole('button', { name: markInterestLabel, exact: true })).toHaveCount(0)
  await expect(talk.getByRole('button', { name: removeInterestLabel, exact: true })).toHaveCount(0)
  const edit = talk.getByRole('button', { name: 'Edit session', exact: true })
  await expect(edit).toBeVisible()
  const hand = talk.getByRole('button', { name: authorInterestLabel, exact: true })
  const handIcon = hand.locator('svg')
  const count = talk.getByLabel('1 interested', { exact: true })
  await expect(handIcon).toHaveCSS('width', '18px')
  await expect(handIcon).toHaveCSS('height', '18px')
  await expect(count).toHaveCSS('font-size', '14px')
  const bounds = (locator: Locator) => locator.evaluate(node => {
    const { x, y, width, height } = node.getBoundingClientRect()
    return { x, y, width, height }
  })
  const avatar = talk.getByTitle('@alice.example.org', { exact: true }).locator('img')
  const [handBox, handIconBox, countBox, formatBox, avatarBox, dateBox] = await Promise.all([
    bounds(hand), bounds(handIcon), bounds(count),
    bounds(talk.getByText('Talk', { exact: true })), bounds(avatar), bounds(talk.locator('time')),
  ])
  const centerY = ({ y, height }: { y: number; height: number }) => y + height / 2
  expect(handBox.width).toBeGreaterThanOrEqual(44)
  expect(handBox.height).toBeGreaterThanOrEqual(44)
  const iconToCountGap = countBox.x - (handIconBox.x + handIconBox.width)
  expect(iconToCountGap).toBeGreaterThanOrEqual(0)
  expect(iconToCountGap).toBeLessThanOrEqual(4)
  expect(Math.abs(centerY(handIconBox) - centerY(countBox))).toBeLessThanOrEqual(1)
  expect(Math.abs(centerY(handIconBox) - centerY(formatBox))).toBeLessThanOrEqual(1)
  expect(Math.abs(centerY(avatarBox) - centerY(formatBox))).toBeLessThanOrEqual(1)
  expect(Math.abs(centerY(dateBox) - centerY(formatBox))).toBeLessThanOrEqual(1)

  const share = talk.getByRole('button', { name: 'Share', exact: true })
  const textLines = await talk.getByText(/^I’ll show how narrow gaps/).evaluate(abstract => {
    const range = document.createRange()
    range.selectNodeContents(abstract)
    return Array.from(range.getClientRects(), ({ top, right }) => ({ top, right }))
  })
  const [editBox, shareBox] = await Promise.all([bounds(edit), bounds(share)])
  expect(editBox.x + editBox.width).toBeLessThan(shareBox.x)
  expect(textLines[0].top).toBeLessThan(editBox.y + editBox.height)
  expect(textLines[0].right).toBeLessThan(editBox.x)
  expect(textLines.some(line => line.top >= shareBox.y + shareBox.height && line.right > editBox.x)).toBe(true)

  const sessions = page.getByRole('region', { name: 'Sessions', exact: true })
  const heading = talk.getByRole('heading', { name: sonarTitle, exact: true })
  const collapsedTitle = sessions.getByRole('link', { name: bobTitle, exact: true }).getByText(bobTitle, { exact: true })
  await expectConsistentSessionTitles(heading, collapsedTitle, 18)
  const expandedPositions = await sonarRowPositions(talk)
  await talk.getByRole('link', { name: 'Collapse session', exact: true }).press('Enter')
  await expect(page).toHaveURL(oceanForumPath)
  const collapsedLink = sessions.getByRole('link', { name: sonarTitle, exact: true })
  await expect(collapsedLink).toBeFocused()
  const collapsedRow = collapsedLink.locator('xpath=ancestor::li[1]')
  expectSameSessionRowPositions(expandedPositions, await sonarRowPositions(collapsedRow))
  await expect(collapsedRow.getByRole('button', { name: 'Edit session', exact: true })).toHaveCount(0)
  await collapsedLink.press('Enter')
  await expect(talk).toBeVisible()
  const listHeader = sessions.locator('header').filter({
    has: page.getByRole('heading', { name: 'Sessions', exact: true }),
  })
  const plainRow = sessions.getByRole('link', { name: bobTitle, exact: true })
  const rowBackground = await plainRow.evaluate(row => getComputedStyle(row).backgroundColor)
  await expect(listHeader).not.toHaveCSS('background-color', rowBackground)
  await expect(listHeader).toHaveCSS('border-bottom-style', 'solid')
  const rows = sessions.getByRole('listitem')
  const latestAliceTitle = 'Comparing multibeam surveys when two ships map the same stretch of seafloor'
  const allTitles = [sonarTitle, bobTitle, latestAliceTitle, 'Add a session']
  await sessions.getByRole('button', { name: 'Date, newest first' }).click()
  await expect(rows).toContainText(allTitles)

  const myInterests = page.getByRole('link', { name: 'My interests', exact: true })
  await myInterests.click()
  await expect(page).toHaveURL(`${sonarTalkPath}?interests=mine`)
  await expect(rows).toContainText([sonarTitle, latestAliceTitle, 'Add a session'])
  await expect(sessions.getByRole('link', { name: bobTitle, exact: true })).toHaveCount(0)
  await page.goBack()
  await expect(page).toHaveURL(sonarTalkPath)
  await expect(myInterests).not.toHaveAttribute('aria-current', 'true')
  await page.goForward()
  await expect(myInterests).toHaveAttribute('aria-current', 'true')
  await myInterests.click()
  await expect(page).toHaveURL(sonarTalkPath)
  await expect(sessions.getByRole('button', { name: 'Date, oldest first' })).toBeVisible()
  await expect(rows).toContainText(allTitles)
  await page.goBack()
  await expect(page).toHaveURL(`${sonarTalkPath}?interests=mine`)
  await page.reload()
  await expect(myInterests).toHaveAttribute('aria-current', 'true')
  await expect(talk).toBeVisible()
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  const shareIcon = share.locator('svg')
  await expect(shareIcon).toBeVisible()
  await expect(shareIcon.locator('path').first()).not.toHaveCSS('fill', 'none')
  await expect.poll(() => shareIcon.evaluate(icon => {
    const { width, height } = icon.getBoundingClientRect()
    return Math.min(width, height)
  })).toBeGreaterThanOrEqual(26)
  await share.click()
  const copy = talk.getByRole('button', { name: 'Copy link', exact: true })
  await expect(copy).toBeFocused()
  await copy.click()
  const publicLink = new URL(sonarTalkPath, page.url()).href
  await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(publicLink)
  await copy.press('Escape')
  await expect(share).toBeFocused()
  await expect(copy).toBeHidden()

  await page.getByRole('button', { name: 'Profile for @alice.example.org' }).click()
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(page).toHaveURL(sonarTalkPath)
  await expect(myInterests).toHaveCount(0)
  await expect(talk.getByRole('button', { name: markInterestLabel, exact: true })).toBeVisible()
  await expect(talk.getByText(publicInterestNotice, { exact: true })).toBeHidden()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)
})

test('a broken author avatar leaves the visible name and published handle available', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  const brokenAvatar = '/missing-author-avatar.svg'
  await page.route(brokenAvatar, route => route.fulfill({ status: 404 }))

  await page.goto(oceanForumPath)
  const row = page.getByRole('link', { name: sonarTitle, exact: true })
  const byline = row.getByTitle('@alice.example.org', { exact: true })
  const avatar = byline.locator('img')
  await expect(avatar).toBeVisible()
  await expect(avatar).toHaveAttribute('referrerpolicy', 'no-referrer')
  await expect(avatar).toHaveCSS('width', '22px')
  await expect(avatar).toHaveCSS('height', '22px')
  await avatar.scrollIntoViewIfNeeded()
  await avatar.evaluate((image: HTMLImageElement, src) => { image.src = src }, brokenAvatar)
  await expect(avatar).toHaveCount(0)
  await expect(byline.getByText('Alice', { exact: true })).toBeVisible()
  await expect(row).toHaveAccessibleDescription(/Published by Alice \(@alice\.example\.org\)/)

  await row.click()
  const expanded = page.getByRole('article', { name: sonarTitle, exact: true })
  const expandedByline = expanded.getByTitle('@alice.example.org', { exact: true })
  await expect(expandedByline.getByText('Alice', { exact: true })).toBeVisible()
  await expect(expandedByline.locator('img')).toHaveCount(0)
  await expect(expanded.getByRole('button', { name: markInterestLabel, exact: true })).toBeVisible()
  await expect(expanded.getByRole('button', { name: 'Share', exact: true })).toBeVisible()
})

test('failed and pending writes preserve the last confirmed interest', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  await page.goto(sonarTalkPath)
  await signIn(page, 'bob')
  const talk = page.getByRole('article', { name: sonarTitle, exact: true })
  const mark = talk.getByRole('button', { name: markInterestLabel, exact: true })
  const remove = talk.getByRole('button', { name: removeInterestLabel, exact: true })
  let responded!: () => void
  const pending = new Promise<void>(resolve => { responded = resolve })
  await page.route('**/api/forums/*/sessions/*/bookmark', async route => {
    await pending
    await route.fulfill({ status: 503, json: { message: 'Interest could not be saved. Try again.' } })
  }, { times: 1 })
  await mark.click()
  await expect(mark).toBeDisabled()
  await expect(talk.getByLabel('1 interested', { exact: true })).toBeVisible()
  responded()
  await expect(talk.getByRole('alert')).toHaveText('Interest could not be saved. Try again.')
  await talk.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(remove).toBeVisible()
  await expect(talk.getByLabel('2 interested', { exact: true })).toBeVisible()
  await remove.hover()
  const tooltip = talk.getByRole('tooltip')
  await expect(tooltip).toHaveText(removeInterestLabel)
  expect(await tooltip.evaluate(node => {
    const { left, right } = node.getBoundingClientRect()
    return left >= 0 && right <= document.documentElement.clientWidth
  })).toBe(true)
  await page.goto(`${oceanForumPath}?interests=mine`)
  const myInterests = page.getByRole('link', { name: 'My interests', exact: true })
  await page.getByRole('link', { name: bobTitle, exact: true }).click()
  const openTalk = page.getByRole('article', { name: bobTitle, exact: true })
  await expect(openTalk).toBeVisible()
  const filteredTalkUrl = page.url()
  const collapsedLink = page.getByRole('link', { name: sonarTitle, exact: true })
  const collapsedRow = collapsedLink.locator('xpath=ancestor::li[1]')

  const removeCollapsed = collapsedRow.getByRole('button', { name: removeInterestLabel, exact: true })
  await collapsedLink.focus()
  await page.keyboard.press('Tab')
  await expect(removeCollapsed).toBeFocused()
  await removeCollapsed.press('Enter')
  await expect(collapsedLink).toHaveCount(0)
  await expect(myInterests).toBeFocused()
  await expect(page).toHaveURL(filteredTalkUrl)
  await expect(openTalk).toBeVisible()
  await expect(talk).toHaveCount(0)

  await myInterests.click()
  await expect(collapsedRow.getByLabel('1 interested', { exact: true })).toBeVisible()
  await collapsedRow.getByRole('button', { name: markInterestLabel, exact: true }).click()
  await expect(collapsedRow.getByLabel('2 interested', { exact: true })).toBeVisible()
  await expect(page).toHaveURL(new URL(filteredTalkUrl).pathname)
  await expect(openTalk).toBeVisible()
  await expect(talk).toHaveCount(0)
})

test('Back and Forward leave an abandoned mark action inactive', async ({ page }) => {
  await page.goto(sonarTalkPath)
  const talk = page.getByRole('article', { name: sonarTitle, exact: true })
  await talk.getByRole('button', { name: markInterestLabel, exact: true }).click()
  await expect(page.getByText(publicInterestNotice, { exact: true })).toBeVisible()
  await page.goBack()
  await expect(talk.getByRole('button', { name: markInterestLabel, exact: true })).toBeVisible()
  await page.goForward()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(page.getByText(publicInterestNotice, { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: 'Bob @bob.example.org', exact: true }).click()
  await expect(talk.getByRole('button', { name: markInterestLabel, exact: true })).toBeVisible()
  await expect(talk.getByLabel('1 interested', { exact: true })).toBeVisible()
})

test('an empty filtered list offers all sessions and keeps the forum visible', async ({ page }) => {
  const { forumPath } = await preparePublishedTalk(page)
  await signOutAlice(page)
  await page.goto(forumPath)
  await signIn(page, 'bob')
  const interests = page.getByRole('link', { name: 'My interests', exact: true })
  await interests.click()
  await expect(page).toHaveURL(`${forumPath}?interests=mine`)
  await expect(page.getByText('No sessions in your interests yet.')).toBeVisible()
  await expect(page.getByText('Field Methods Exchange', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: 'Show all sessions', exact: true }).click()
  await expect(page).toHaveURL(forumPath)
  await expect(page.getByRole('link', { name: 'Add a session', exact: true })).toBeVisible()
})
