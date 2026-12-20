import { expect, type Browser, type Locator, type Page, type TestInfo } from '@playwright/test'
import type { DemoInboxMessage } from '../../../demo/demo_newsletter_provider.ts'
import {
  bobAbstract, bobEstimatedDurationMinutes, bobPresentationLanguage, bobSessionPath, bobTitle, forumName, publishFirstSession,
} from '../forum_updates_fixtures.ts'
import { captureWalkthrough } from './capture.ts'

export async function deliveredMessages(page: Page): Promise<DemoInboxMessage[]> {
  const response = await page.context().request.get(new URL('/api/demo/inbox', page.url()).href)
  expect(response.ok()).toBe(true)
  return response.json()
}

export async function openSubscription(page: Page) {
  await subscriptionTrigger(page).click()
  const form = page.getByRole('form', { name: 'Subscribe by email' })
  await expect(form.getByRole('textbox', { name: 'Email address' })).toBeVisible()
  return form
}

export function subscriptionTrigger(page: Page) {
  return page.getByRole('button', { name: 'Subscribe by email', exact: true })
}

export function subscriptionPanel(page: Page) {
  return page.getByRole('dialog', { name: 'Forum updates' })
}

export function documentTop(locator: Locator) {
  return locator.evaluate(element => element.getBoundingClientRect().top + window.scrollY)
}

export async function subscribeToForumEmails(
  browser: Browser,
  charlie: Page,
  emptyForumLink: string,
  testInfo: TestInfo,
) {
  await charlie.goto(emptyForumLink)
  await expect(charlie.getByRole('link', { name: 'Demo inbox' })).toHaveCount(0)
  const signInLink = charlie.getByRole('link', { name: 'Sign in', exact: true })
  await expect(signInLink).toBeVisible()
  await expect(charlie.getByText(forumName, { exact: true })).toBeVisible()
  const sessions = charlie.getByRole('region', { name: 'Sessions' })
  await expect(sessions.getByRole('listitem')).toHaveCount(1)
  await expect(sessions.getByRole('link', { name: 'Add a session' })).toBeVisible()
  const sessionsTop = await documentTop(sessions)

  const signup = await openSubscription(charlie)
  expect(await documentTop(sessions)).toBeCloseTo(sessionsTop, 0)
  const panel = subscriptionPanel(charlie)
  await expect(panel.getByRole('heading', { name: 'Forum updates' })).toBeVisible()
  const triggerBox = (await subscriptionTrigger(charlie).boundingBox())!
  const panelBox = (await panel.boundingBox())!
  expect(panelBox.x + panelBox.width).toBeCloseTo(triggerBox.x + triggerBox.width, 0)
  const gap = panelBox.y - triggerBox.y - triggerBox.height
  expect(gap).toBeGreaterThanOrEqual(0)
  expect(gap).toBeLessThan(24)
  await expect(signup).toContainText(`Get one email for each new session published in ${forumName}.`)
  await expect(signup).toContainText('Use an example email address. This demo does not send email.')
  await expect(signup.getByText('Unsubscribe anytime.', { exact: true })).toBeVisible()
  await expect(signup.getByRole('link', { name: 'Privacy information' })).toBeVisible()
  const email = signup.getByRole('textbox', { name: 'Email address' })
  await expect(email).toBeFocused()
  await email.fill('charlie@example.org')
  await captureWalkthrough(charlie, 'subscribe_by_email', testInfo)
  await signup.getByRole('button', { name: 'Subscribe', exact: true }).click()
  await expect(charlie.getByRole('status')).toContainText(`charlie@example.org is subscribed to ${forumName}.`)
  await expect(charlie).toHaveURL(emptyForumLink)
  await expect(sessions.getByRole('listitem')).toHaveCount(1)
  expect(await documentTop(sessions)).toBeCloseTo(sessionsTop, 0)
  await expect(panel.getByRole('link', { name: 'Demo inbox' })).toHaveCount(0)
  await captureWalkthrough(charlie, 'subscription_saved', testInfo)

  await publishFirstSession(browser, emptyForumLink)

  const messages = await deliveredMessages(charlie)
  expect(messages).toHaveLength(1)
  const message = messages[0]
  expect(message).toMatchObject({ forumName, sessionTitle: bobTitle, authorHandle: 'bob.example.org', sessionPath: bobSessionPath })

  await charlie.goto(new URL(message.sessionPath, emptyForumLink).href)
  await expect(charlie).toHaveURL(new URL(bobSessionPath, emptyForumLink).href)
  const session = charlie.getByRole('article', { name: bobTitle })
  await expect(session).toContainText(bobAbstract)
  await expect(session.getByText(`${bobEstimatedDurationMinutes} minutes`, { exact: true })).toBeVisible()
  await expect(session.getByText(bobPresentationLanguage, { exact: true })).toBeVisible()
  await expect(signInLink).toBeVisible()
  await captureWalkthrough(charlie, 'open_session_from_email', testInfo)

  await charlie.goto(new URL(message.unsubscribePath, emptyForumLink).href)
  await expect(charlie.getByRole('link', { name: 'Demo inbox' })).toHaveCount(0)
  await expect(charlie.getByRole('heading', { name: `Unsubscribe from ${forumName}` })).toBeVisible()
  await charlie.getByRole('button', { name: 'Unsubscribe', exact: true }).click()
  const status = charlie.getByRole('status')
  await expect(status).toHaveText(`You are unsubscribed from ${forumName}.`)
  await captureWalkthrough(charlie, 'unsubscribe', testInfo)
  await charlie.reload()
  await expect(status).toHaveText(`You are unsubscribed from ${forumName}.`)
}
