import { expect } from '@playwright/test'
import { signIn } from './forum_updates_fixtures.ts'
import { test } from './isolated_demo.ts'
import { preparePublishedTalk, signOutAlice } from './walkthrough/clarify_what_a_shared_session_will_cover.ts'
import { bobTitle, findTheSessionsIWantToAttend, oceanForumPath, sonarTalkPath, sonarTitle } from './walkthrough/find_the_sessions_i_want_to_attend.ts'

test('Bob marks interest, finds his talks, and removes his bookmark', {
  tag: '@walkthrough',
}, ({ page }, testInfo) => findTheSessionsIWantToAttend(page, testInfo))

test('a direct filtered link and history respect the active account', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto(sonarTalkPath)
  await signIn(page, 'alice')
  const talk = page.getByRole('article', { name: sonarTitle, exact: true })
  await expect(talk.getByLabel('1 interested', { exact: true })).toBeVisible()
  await expect(talk.getByRole('button', { name: 'Mark interest' })).toHaveCount(0)
  await expect(talk.getByRole('button', { name: 'Edit session' })).toBeVisible()
  const sessions = page.getByRole('region', { name: 'Sessions', exact: true })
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
  await page.getByRole('button', { name: 'Profile for @alice.example.org' }).click()
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(page).toHaveURL(sonarTalkPath)
  await expect(myInterests).toHaveCount(0)
  await expect(talk.getByRole('button', { name: 'Mark interest' })).toBeVisible()
  await expect(talk.getByText('Your interest is public on ATproto')).toBeVisible()
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(360)
})

test('failed and pending writes preserve the last confirmed interest', async ({ page }) => {
  await page.goto(sonarTalkPath)
  await signIn(page, 'bob')
  const talk = page.getByRole('article', { name: sonarTitle, exact: true })
  const mark = talk.getByRole('button', { name: 'Mark interest', exact: true })
  const remove = talk.getByRole('button', { name: 'Remove interest', exact: true })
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
  await page.goto(`${oceanForumPath}?interests=mine`)
  await expect(page.getByRole('link', { name: sonarTitle, exact: true })).toBeVisible()
})

test('Back and Forward leave an abandoned mark action inactive', async ({ page }) => {
  await page.goto(sonarTalkPath)
  const talk = page.getByRole('article', { name: sonarTitle, exact: true })
  await talk.getByRole('button', { name: 'Mark interest', exact: true }).click()
  await expect(page.getByText('Your interest is public on ATproto')).toBeVisible()
  await page.goBack()
  await expect(talk.getByRole('button', { name: 'Mark interest', exact: true })).toBeVisible()
  await page.goForward()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(page.getByText('Your interest is public on ATproto')).toHaveCount(0)
  await page.getByRole('button', { name: 'Bob @bob.example.org', exact: true }).click()
  await expect(talk.getByRole('button', { name: 'Mark interest', exact: true })).toBeVisible()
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
