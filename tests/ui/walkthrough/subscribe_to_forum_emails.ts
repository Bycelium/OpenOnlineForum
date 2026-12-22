import { expect, type Browser, type Locator, type Page, type TestInfo } from '@playwright/test'
import {
  bobAbstract, bobEstimatedDurationMinutes, bobPresentationLanguage, bobSessionPath, bobTitle, forumName, publishFirstSession,
} from '../forum_updates_fixtures.ts'
import { captureWalkthrough } from './capture.ts'

interface InboxMessage {
  kind: 'digest' | 'rejoin'
  subject: string
  html: string
}

export async function deliveredMessages(page: Page): Promise<InboxMessage[]> {
  const response = await page.context().request.get(new URL('/api/demo/inbox', page.url()).href)
  expect(response.ok()).toBe(true)
  return response.json()
}

export async function advanceDemoDay(request: Page['request'], url: string) {
  const { origin } = new URL(url)
  await expect(request.post(`${origin}/api/demo/advance-day`, { headers: { Origin: origin } })).resolves.toBeOK()
}

export function signupStatus(forumName: string) {
  return `Email request received for ${forumName}. If you need to confirm, check your email.`
}

async function previewEmail(browser: Browser, message: InboxMessage, origin: string, testInfo: TestInfo) {
  const page = await browser.newPage({ viewport: { width: 680, height: 1000 } })
  try {
    await page.route('**/*', route => route.abort())
    await page.setContent(message.html)
    const content = page.locator('main')
    const links = message.kind === 'digest'
      ? [
          { locator: content.getByRole('link', { name: `${bobTitle} @bob.example.org`, exact: true }), path: bobSessionPath },
          { locator: content.getByRole('link', { name: 'Unsubscribe', exact: true }), path: '/email/forum/unsubscribe' },
        ]
      : [{ locator: content.getByRole('link', { name: 'Open confirmation page', exact: true }), path: '/email/forum/rejoin' }]
    for (const width of [320, 680]) {
      await page.setViewportSize({ width, height: 1000 })
      await expect(content.getByRole('heading', { name: forumName, exact: true })).toBeVisible()
      await expect(content.getByText('Open Online Forums', { exact: true })).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width)
      for (const { locator } of links) await expect(locator).toBeVisible()
      if (message.kind === 'digest') {
        await expect(content.getByText('@bob.example.org', { exact: true })).toBeVisible()
        await expect(content.getByText('1 new session', { exact: true })).toBeVisible()
      } else {
        await expect(content.getByText(/24 hours/)).toBeVisible()
        await expect(content.getByText(/ignore this email/i)).toBeVisible()
      }
    }
    await captureWalkthrough(page, message.kind === 'digest' ? 'forum_digest' : 'rejoin_email', testInfo)
    return await Promise.all(links.map(async ({ locator, path }) => {
      const href = await locator.getAttribute('href')
      expect(href).toBeTruthy()
      const url = new URL(href!, origin)
      expect(url.origin).toBe(new URL(origin).origin)
      expect(url.pathname).toBe(path)
      return url.href
    }))
  } finally {
    await page.close()
  }
}

export async function openSubscription(page: Page) {
  await subscriptionTrigger(page).click()
  const form = page.getByRole('form', { name: 'Forum updates' })
  await expect(form.getByRole('textbox', { name: 'Email address' })).toBeVisible()
  return form
}

export function subscriptionTrigger(page: Page) {
  return page.getByRole('button', { name: 'Notify me by email', exact: true })
}

export async function expectSignupCopy(form: Locator, name: string) {
  const details = `We’ll email you when ${name} has new sessions, at most once a day.`
  await expect(form.getByText(details, { exact: true })).toBeVisible()
  await expect(form.locator('strong').filter({ hasText: name })).toBeVisible()
  const email = form.getByRole('textbox', { name: 'Email address' })
  await expect(email).toHaveAccessibleDescription(details)
  await expect(email).not.toHaveAttribute('placeholder')
  await expect(form.getByText(/Get a daily email|example email address|Lettermint preview/)).toHaveCount(0)
}

export async function expectEmailPrivacy(page: Page) {
  await expect(page.getByRole('heading', { name: 'Privacy information' })).toBeVisible()
  const notice = page.getByRole('region', { name: 'Forum emails' })
  await expect(notice).toContainText(/On openonlineforums\.org,.*at most one update per forum per day, when there are new sessions/)
  await expect(notice).toContainText(/Lettermint processes your email address/)
  await expect(notice).toContainText(/address stays private/)
  await expect(notice).toContainText(/Unsubscribe link.*confirmation link/)
  await expect(notice).toContainText(/subscription and opt-out history.*hard bounce.*spam complaint/)
  await expect(notice.getByText(/example email address|Lettermint preview|demo inbox/)).toHaveCount(0)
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
  await expectSignupCopy(signup, forumName)
  await expect(signup.getByText('Unsubscribe anytime.', { exact: true })).toBeVisible()
  await expect(signup.getByRole('link', { name: 'Privacy information' })).toBeVisible()
  const email = signup.getByRole('textbox', { name: 'Email address' })
  await expect(email).toBeFocused()
  await email.fill('charlie@example.org')
  await captureWalkthrough(charlie, 'subscribe_by_email', testInfo)
  await signup.getByRole('button', { name: 'Subscribe', exact: true }).click()
  await expect(charlie.getByRole('status')).toHaveText(signupStatus(forumName))
  await expect(charlie).toHaveURL(emptyForumLink)
  await expect(sessions.getByRole('listitem')).toHaveCount(1)
  expect(await documentTop(sessions)).toBeCloseTo(sessionsTop, 0)
  await expect(panel.getByRole('link', { name: 'Demo inbox' })).toHaveCount(0)
  await captureWalkthrough(charlie, 'subscription_saved', testInfo)

  await publishFirstSession(browser, emptyForumLink)

  expect(await deliveredMessages(charlie)).toEqual([])
  await advanceDemoDay(charlie.request, emptyForumLink)
  const messages = await deliveredMessages(charlie)
  expect(messages).toHaveLength(1)
  const message = messages[0]
  expect(message.kind).toBe('digest')
  expect(message.subject).toContain(forumName)
  expect(message.html).toContain(bobTitle)
  expect(message.html).toContain('bob.example.org')

  const [sessionLink, unsubscribeLink] = await previewEmail(browser, message, emptyForumLink, testInfo)
  await charlie.goto(sessionLink)
  await expect(charlie).toHaveURL(new URL(bobSessionPath, emptyForumLink).href)
  const session = charlie.getByRole('article', { name: bobTitle })
  await expect(session).toContainText(bobAbstract)
  await expect(session.getByText(`${bobEstimatedDurationMinutes} minutes`, { exact: true })).toBeVisible()
  await expect(session.getByText(bobPresentationLanguage, { exact: true })).toBeVisible()
  await expect(signInLink).toBeVisible()
  await captureWalkthrough(charlie, 'open_session_from_email', testInfo)

  await charlie.goto(unsubscribeLink)
  await expect(charlie.getByRole('link', { name: 'Demo inbox' })).toHaveCount(0)
  await expect(charlie.getByRole('heading', { name: `Unsubscribe from ${forumName}` })).toBeVisible()
  await charlie.getByRole('button', { name: 'Unsubscribe', exact: true }).click()
  const status = charlie.getByRole('status')
  await expect(status).toHaveText(`You are unsubscribed from ${forumName}.`)
  await captureWalkthrough(charlie, 'unsubscribe', testInfo)
  await charlie.reload()
  await expect(status).toHaveText(`You are unsubscribed from ${forumName}.`)

  await charlie.goto(emptyForumLink)
  const resubscribe = await openSubscription(charlie)
  await resubscribe.getByRole('textbox', { name: 'Email address' }).fill('charlie@example.org')
  await resubscribe.getByRole('button', { name: 'Subscribe', exact: true }).click()
  await expect(charlie.getByRole('status')).toHaveText(signupStatus(forumName))
  await expect.poll(async () => (await deliveredMessages(charlie))[0]?.kind).toBe('rejoin')
  const [confirmation] = await deliveredMessages(charlie)
  expect(confirmation.kind).toBe('rejoin')
  const [rejoinLink] = await previewEmail(browser, confirmation, emptyForumLink, testInfo)
  await charlie.goto(rejoinLink)
  await expect(charlie.getByRole('heading', { name: `Rejoin ${forumName}` })).toBeVisible()
  await charlie.getByRole('button', { name: 'Confirm rejoin', exact: true }).click()
  await expect(status).toHaveText(`You are subscribed to ${forumName}.`)
  await captureWalkthrough(charlie, 'rejoin', testInfo)
}
