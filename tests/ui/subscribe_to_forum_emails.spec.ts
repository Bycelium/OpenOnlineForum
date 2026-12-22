import { expect } from '@playwright/test'
import { closePage } from './coverage/fixtures.ts'
import { aliceTitle, forumDescription, publish, seedForum, signIn, test } from './forum_updates_fixtures.ts'
import { advanceDemoDay, deliveredMessages, documentTop, openSubscription, signupStatus, subscribeToForumEmails, subscriptionPanel, subscriptionTrigger } from './walkthrough/subscribe_to_forum_emails.ts'

test('Charlie subscribes to an empty forum, reads the first session from a digest, unsubscribes, and rejoins', {
  tag: '@walkthrough',
}, ({ browser, emptyForumLink, page }, testInfo) => subscribeToForumEmails(browser, page, emptyForumLink, testInfo))

test('a signed-in reader can open, dismiss and submit forum signup while keeping a talk open', async ({ page, request }) => {
  const forum = await seedForum(request, 'Credit for Replication', true)
  const path = `/${forum.slug}/who-gets-credit-for-replication`
  await page.goto(path)
  await signIn(page, 'alice')
  const session = page.getByRole('article', { name: aliceTitle })
  await expect(session).toContainText('Replication work can take months.')
  const sessions = page.getByRole('region', { name: 'Sessions' })
  const sessionsTop = await documentTop(sessions)
  const sessionTop = await documentTop(session)

  async function expectTalkAndSessionsInPlace() {
    await expect(page).toHaveURL(path)
    await expect(sessions).toBeVisible()
    await expect(session).toContainText('Replication work can take months.')
    expect(await documentTop(sessions)).toBeCloseTo(sessionsTop, 0)
    expect(await documentTop(session)).toBeCloseTo(sessionTop, 0)
  }

  const signup = await openSubscription(page)
  await expectTalkAndSessionsInPlace()
  await expect(signup).toContainText(`Get a daily email when there are new sessions in ${forum.name}.`)
  const email = signup.getByRole('textbox', { name: 'Email address' })
  await expect(email).toBeFocused()
  await expect(email).toHaveValue('')

  await page.getByText(forumDescription, { exact: true }).click()
  await expect(subscriptionPanel(page)).toBeHidden()
  await expectTalkAndSessionsInPlace()
  await openSubscription(page)
  await expect(email).toBeFocused()

  await email.fill('replication-reader@example.org')
  await signup.getByRole('button', { name: 'Subscribe', exact: true }).click()
  await expect(page.getByRole('status')).toHaveText(signupStatus(forum.name))
  await expectTalkAndSessionsInPlace()

  const panel = subscriptionPanel(page)
  await panel.getByRole('button', { name: 'Close forum updates' }).click()
  await expect(panel).toBeHidden()
  await expect(subscriptionTrigger(page)).toBeFocused()
  await expectTalkAndSessionsInPlace()
})

test('immediately reopening the subscription popover resets the form and focuses the email field', async ({ page, request }) => {
  const forum = await seedForum(request, 'Field Notes')
  await page.goto(`/${forum.slug}`)
  const form = await openSubscription(page)
  const email = form.getByRole('textbox', { name: 'Email address' })
  const trigger = subscriptionTrigger(page)

  async function reopenPopover() {
    await trigger.evaluate(element => {
      const button = element as HTMLButtonElement
      const panel = button.popoverTargetElement
      if (!(panel instanceof HTMLElement)) throw new Error('Subscription popover is missing.')
      panel.hidePopover()
      button.click()
    })
    await expect(email).toBeFocused()
    await expect(email).toHaveValue('')
  }

  await email.fill('invalid-address')
  await email.press('Enter')
  await expect(form.getByRole('alert')).toBeVisible()
  await reopenPopover()
  await expect(form.getByRole('alert')).toHaveCount(0)

  await email.fill('reader@example.org')
  await email.press('Enter')
  await expect(subscriptionPanel(page).getByRole('status')).toHaveText(signupStatus(forum.name))
  await reopenPopover()
  await expect(subscriptionPanel(page).getByRole('status')).toBeEmpty()
})

test('a mobile reader can subscribe before the first session and retry with the same address', async ({ page, request, browser, baseURL }) => {
  const forum = await seedForum(request, 'Open Research Workflows')
  const otherForum = await seedForum(request, 'Shared Research Materials')
  const path = `/${forum.slug}`
  const emailAddress = 'workflow-reader@example.org'
  await page.setViewportSize({ width: 340, height: 680 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(path)
  const sessions = page.getByRole('region', { name: 'Sessions' })
  await expect(sessions.getByRole('listitem')).toHaveCount(1)
  const sessionsTop = await documentTop(sessions)
  const trigger = subscriptionTrigger(page)
  await trigger.focus()
  await expect(trigger).toHaveCSS('outline-style', 'solid')
  await trigger.press('Enter')
  const form = page.getByRole('form', { name: 'Subscribe by email' })
  const email = form.getByRole('textbox', { name: 'Email address' })
  await expect(email).toBeFocused()
  expect(await documentTop(sessions)).toBeCloseTo(sessionsTop, 0)
  const panel = subscriptionPanel(page)
  await expect(panel).toBeVisible()
  await expect(trigger).toBeInViewport({ ratio: 1 })
  const triggerBox = (await trigger.boundingBox())!
  const panelBox = (await panel.boundingBox())!
  expect(Math.abs(panelBox.x - triggerBox.x)).toBeLessThanOrEqual(1)
  const gap = panelBox.y - triggerBox.y - triggerBox.height
  expect(gap).toBeGreaterThanOrEqual(0)
  expect(gap).toBeLessThan(24)
  expect(panelBox.x).toBeGreaterThanOrEqual(0)
  expect(panelBox.y).toBeGreaterThanOrEqual(0)
  expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(340)
  expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(680)
  await email.press('Escape')
  await expect(panel).toBeHidden()
  await expect(trigger).toBeFocused()
  expect(await documentTop(sessions)).toBeCloseTo(sessionsTop, 0)

  await trigger.press('Enter')
  await expect(email).toBeFocused()
  const [privacyPage] = await Promise.all([
    page.waitForEvent('popup'),
    form.getByRole('link', { name: 'Privacy information' }).click(),
  ])
  await expect(privacyPage.getByRole('heading', { name: 'Privacy information' })).toBeVisible()
  await expect(privacyPage.getByRole('heading', { name: 'Forum emails' })).toBeVisible()
  await expect(privacyPage.getByText('Use an example email address. This demo does not send email.')).toBeVisible()
  await expect(privacyPage.getByRole('link', { name: 'Demo inbox' })).toHaveCount(0)
  await closePage(privacyPage)
  await email.fill('invalid-address')
  await email.press('Enter')
  await expect(form.getByRole('alert')).toContainText(/valid email address/i)
  await expect(email).toHaveValue('invalid-address')

  await page.route(`**/api/forums/${forum.id}/subscribe`, route => route.fulfill({ status: 503, json: {} }), { times: 1 })
  await email.fill(emailAddress)
  await email.press('Enter')
  await expect(form.getByRole('alert')).toContainText(/could not save/i)
  await expect(email).toHaveValue(emailAddress)
  await email.press('Enter')
  await expect(page.getByRole('status')).toHaveText(signupStatus(forum.name))
  await expect(page).toHaveURL(path)
  expect(await documentTop(sessions)).toBeCloseTo(sessionsTop, 0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(340)

  const bob = await browser.newPage({ baseURL })
  try {
    await bob.goto(path)
    await signIn(bob, 'bob')
    await publish(bob, {
      title: 'Credit for open workflows', abstract: 'A case study on research workflows shared between labs.',
      estimatedDurationMinutes: 15, presentationLanguage: 'English',
    })
    await bob.goto(`/${otherForum.slug}`)
    await publish(bob, {
      title: 'Giving credit to sample libraries', abstract: 'How labs can cite shared samples in publications.',
      estimatedDurationMinutes: 15, presentationLanguage: 'English',
    })
  } finally {
    await closePage(bob)
  }
  expect(await deliveredMessages(page)).toEqual([])
  await advanceDemoDay(page.request, page.url())
  const messages = await deliveredMessages(page)
  expect(messages).toHaveLength(1)
  expect(messages[0].html).toContain('Credit for open workflows')
})

test('simultaneous signups in two tabs keep both forums in the same demo inbox', async ({ context, page, request }) => {
  const first = await seedForum(request, 'Research Archives')
  const second = await seedForum(request, 'Research Replication')
  const otherTab = await context.newPage()
  let sendFirstResponse = () => {}
  const responseHeld = new Promise<void>(resolve => { sendFirstResponse = resolve })
  const firstSignup = `/api/forums/${first.id}/subscribe`
  const secondSignup = `/api/forums/${second.id}/subscribe`
  let secondResponseReceived = false
  otherTab.on('response', response => {
    if (response.url().endsWith(secondSignup)) secondResponseReceived = true
  })

  await page.route(`**${firstSignup}`, async route => {
    // Hold the first browser cookie until either the other tab queues or it completes a second signup.
    const response = await request.post(firstSignup, { data: route.request().postDataJSON() })
    await responseHeld
    await route.fulfill({ response })
  })

  try {
    await page.goto(`/${first.slug}`)
    await otherTab.goto(`/${second.slug}`)
    const firstForm = await openSubscription(page)
    const secondForm = await openSubscription(otherTab)
    await firstForm.getByRole('textbox', { name: 'Email address' }).fill('archives@example.org')
    await secondForm.getByRole('textbox', { name: 'Email address' }).fill('replication@example.org')
    const firstSignupStarted = page.waitForRequest(`**${firstSignup}`)
    await firstForm.getByRole('button', { name: 'Subscribe', exact: true }).click()
    await firstSignupStarted
    await secondForm.getByRole('button', { name: 'Subscribe', exact: true }).click()
    await expect.poll(async () => secondResponseReceived || await otherTab.evaluate(async () =>
      ((await navigator.locks.query()).pending?.length ?? 0) > 0)).toBe(true)
  } finally {
    sendFirstResponse()
  }

  await expect(page.getByRole('status')).toHaveText(signupStatus(first.name))
  await expect(otherTab.getByRole('status')).toHaveText(signupStatus(second.name))
  await expect(request.post('/api/sign-in', { data: { account: 'bob' } })).resolves.toBeOK()
  const talks = [
    { forum: first, title: 'Cataloging long-term archives' },
    { forum: second, title: 'Recording replication outcomes' },
  ]
  for (const { forum, title } of talks) {
    await expect(request.post(`/api/forums/${forum.id}/sessions`, {
      data: { format: 'talk', title, abstract: 'A short abstract.', estimatedDurationMinutes: 5, presentationLanguage: 'English' },
    })).resolves.toBeOK()
  }

  expect(await deliveredMessages(page)).toEqual([])
  await advanceDemoDay(page.request, page.url())
  const messages = await deliveredMessages(page)
  expect(messages).toHaveLength(2)
  for (const { title } of talks) expect(messages.some(message => message.html.includes(title))).toBe(true)
})

test('an unavailable email link offers a readable recovery without a confirmation action', async ({ page }) => {
  for (const [link, heading, action] of [
    ['unsubscribe', 'Unsubscribe from forum emails', 'Unsubscribe'],
    ['rejoin', 'Rejoin forum emails', 'Confirm rejoin'],
  ]) {
    await page.goto(`/email/forum/${link}?token=unknown`)
    await expect(page.getByRole('heading', { name: heading })).toBeVisible()
    await expect(page.getByRole('alert')).toContainText('could not be opened')
    await expect(page.getByRole('button', { name: action, exact: true })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Open Online Forums' })).toHaveAttribute('href', '/')
  }
})
