import { expect, type Locator, type Page } from '@playwright/test'
import type { DemoInboxMessage } from '../../demo/demo_newsletter_provider.ts'
import { closePage } from './coverage/fixtures.ts'
import { aliceTitle, bobAbstract, bobProposalPath, bobTitle, forumDescription, forumName, publish, publishFirstProposal, seedForum, signIn, test } from './forum_updates_fixtures.ts'
import { captureWalkthrough } from './walkthrough/capture.ts'

async function deliveredMessages(page: Page): Promise<DemoInboxMessage[]> {
  const response = await page.context().request.get(new URL('/api/demo/inbox', page.url()).href)
  expect(response.ok()).toBe(true)
  return response.json()
}

async function openSubscription(page: Page) {
  await subscriptionTrigger(page).click()
  const form = page.getByRole('form', { name: 'Subscribe by email' })
  await expect(form.getByRole('textbox', { name: 'Email address' })).toBeVisible()
  return form
}

function subscriptionTrigger(page: Page) {
  return page.getByRole('button', { name: 'Subscribe by email', exact: true })
}

function subscriptionPanel(page: Page) {
  return page.getByRole('dialog', { name: 'Forum updates' })
}

function documentTop(locator: Locator) {
  return locator.evaluate(element => element.getBoundingClientRect().top + window.scrollY)
}

test('Charlie subscribes to an empty forum, reads the first proposal from email, and unsubscribes', {
  tag: '@walkthrough',
}, async ({ browser, emptyForumLink, page: charlie }, testInfo) => {
  await charlie.goto(emptyForumLink)
  await expect(charlie.getByRole('link', { name: 'Demo inbox' })).toHaveCount(0)
  const signInLink = charlie.getByRole('link', { name: 'Sign in', exact: true })
  await expect(signInLink).toBeVisible()
  await expect(charlie.getByText(forumName, { exact: true })).toBeVisible()
  const sessions = charlie.getByRole('region', { name: 'Sessions' })
  await expect(sessions.getByRole('listitem')).toHaveCount(1)
  await expect(sessions.getByRole('link', { name: 'Propose a session' })).toBeVisible()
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
  await expect(signup).toContainText(`Get one email for each new talk proposed in ${forumName}.`)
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

  await publishFirstProposal(browser, emptyForumLink)

  const messages = await deliveredMessages(charlie)
  expect(messages).toHaveLength(1)
  const message = messages[0]
  expect(message).toMatchObject({ forumName, proposalTitle: bobTitle, authorHandle: 'bob.example.org', proposalPath: bobProposalPath })

  await charlie.goto(new URL(message.proposalPath, emptyForumLink).href)
  await expect(charlie).toHaveURL(new URL(bobProposalPath, emptyForumLink).href)
  await expect(charlie.getByRole('article', { name: bobTitle })).toContainText(bobAbstract)
  await expect(signInLink).toBeVisible()
  await captureWalkthrough(charlie, 'open_proposal_from_email', testInfo)

  await charlie.goto(new URL(message.unsubscribePath, emptyForumLink).href)
  await expect(charlie.getByRole('link', { name: 'Demo inbox' })).toHaveCount(0)
  await expect(charlie.getByRole('heading', { name: `Unsubscribe from ${forumName}` })).toBeVisible()
  await charlie.getByRole('button', { name: 'Unsubscribe', exact: true }).click()
  const status = charlie.getByRole('status')
  await expect(status).toHaveText(`You are unsubscribed from ${forumName}.`)
  await captureWalkthrough(charlie, 'unsubscribe', testInfo)
  await charlie.reload()
  await expect(status).toHaveText(`You are unsubscribed from ${forumName}.`)
})

test('a signed-in reader can open, dismiss and submit forum signup while keeping a talk open', async ({ page, request }) => {
  const forum = await seedForum(request, 'Credit for Replication', true)
  const path = `/${forum.slug}/who-gets-credit-for-replication`
  await page.goto(path)
  await signIn(page, 'alice')
  const proposal = page.getByRole('article', { name: aliceTitle })
  await expect(proposal).toContainText('Replication work can take months.')
  const sessions = page.getByRole('region', { name: 'Sessions' })
  const sessionsTop = await documentTop(sessions)
  const proposalTop = await documentTop(proposal)

  async function expectTalkAndSessionsInPlace() {
    await expect(page).toHaveURL(path)
    await expect(sessions).toBeVisible()
    await expect(proposal).toContainText('Replication work can take months.')
    expect(await documentTop(sessions)).toBeCloseTo(sessionsTop, 0)
    expect(await documentTop(proposal)).toBeCloseTo(proposalTop, 0)
  }

  const signup = await openSubscription(page)
  await expectTalkAndSessionsInPlace()
  await expect(signup).toContainText(`Get one email for each new talk proposed in ${forum.name}.`)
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
  await expect(page.getByRole('status')).toContainText(`replication-reader@example.org is subscribed to ${forum.name}.`)
  await expectTalkAndSessionsInPlace()

  const panel = subscriptionPanel(page)
  await panel.getByRole('button', { name: 'Close forum updates' }).click()
  await expect(panel).toBeHidden()
  await expect(subscriptionTrigger(page)).toBeFocused()
  await expectTalkAndSessionsInPlace()
})

test('a mobile reader can subscribe before the first proposal and retry with the same address', async ({ page, request, browser, baseURL }) => {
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
  await expect(page.getByRole('status')).toContainText(`${emailAddress} is subscribed to ${forum.name}.`)
  await expect(page).toHaveURL(path)
  expect(await documentTop(sessions)).toBeCloseTo(sessionsTop, 0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(340)

  const bob = await browser.newPage({ baseURL })
  try {
    await bob.goto(path)
    await signIn(bob, 'bob')
    await publish(bob, 'Credit for open workflows', 'A case study on research workflows shared between labs.')
    await bob.goto(`/${otherForum.slug}`)
    await publish(bob, 'Giving credit to sample libraries', 'How labs can cite shared samples in publications.')
  } finally {
    await closePage(bob)
  }
  const messages = await deliveredMessages(page)
  expect(messages).toHaveLength(1)
  expect(messages[0].proposalTitle).toBe('Credit for open workflows')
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

  await expect(page.getByRole('status')).toContainText(`is subscribed to ${first.name}.`)
  await expect(otherTab.getByRole('status')).toContainText(`is subscribed to ${second.name}.`)
  await expect(request.post('/api/sign-in', { data: { account: 'bob' } })).resolves.toBeOK()
  const talks = [
    { forum: first, title: 'Cataloging long-term archives' },
    { forum: second, title: 'Recording replication outcomes' },
  ]
  for (const { forum, title } of talks) {
    await expect(request.post(`/api/forums/${forum.id}/proposals`, {
      data: { format: 'talk', title, abstract: 'A short abstract.' },
    })).resolves.toBeOK()
  }

  const messages = await deliveredMessages(page)
  expect(messages.map(message => message.proposalTitle).sort()).toEqual(talks.map(talk => talk.title).sort())
})
