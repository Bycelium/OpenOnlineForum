import { expect, type APIRequestContext, type Locator, type Page, type Request } from '@playwright/test'
import { closePage, test } from './coverage/fixtures.ts'
import type { ForumView } from '../../src/ports/queries/forum_queries.ts'
import type { SessionDetails } from '../../src/ports/queries/session_queries.ts'

import { forumDescription, signIn } from './forum_updates_fixtures.ts'
import { authorInterestLabel, bobTitle, markInterestLabel, oceanForumPath, sonarTalkPath, sonarTitle } from './walkthrough/find_the_sessions_i_want_to_attend.ts'
import { abstract, abstractOpening, aliceAccountName, bobAccountName, demoAccounts, shareATalkIdeaWithOtherResearchers, title } from './walkthrough/share_a_talk_idea_with_other_researchers.ts'

async function signInFromDirectory(page: Page) {
  const header = page.getByRole('banner')
  await header.getByRole('link', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL('/sign-in')
  await demoAccounts(page).getByRole('button', { name: aliceAccountName, exact: true }).click()
  await expect(page).toHaveURL('/')
  await expect(header.getByRole('button', { name: /@alice\.example\.org/ })).toBeVisible()
}

test('Alice sends a talk link that Charlie can open and copy while signed out', {
  tag: '@walkthrough',
}, ({ page }, testInfo) => shareATalkIdeaWithOtherResearchers(page, testInfo))

test('a session requires a whole-minute estimate and a presentation language', async ({ page, request }) => {
  await page.setViewportSize({ width: 320, height: 740 })
  const { forumPath } = await seedForum(request, 'Lightning Talks in Field Research')
  await page.goto('/')
  await signInFromDirectory(page)
  await page.goto(forumPath)
  await page.getByRole('link', { name: 'Add a session', exact: true }).click()
  const addSessionUrl = page.url()
  const duration = page.getByRole('spinbutton', { name: 'Estimated duration', exact: true })
  const language = page.getByRole('textbox', { name: 'Presentation language', exact: true })
  const publish = page.getByRole('button', { name: 'Publish session', exact: true })
  const sessionTitle = 'Checking a field calibration'
  const sessionAbstract = 'A short demonstration of how to check sensor calibration in the field.'
  await page.getByLabel('Session title').fill(sessionTitle)
  await page.getByRole('textbox', { name: 'Abstract' }).fill(sessionAbstract)
  await expect(language).toHaveValue('')
  await expect(language).toHaveAttribute('maxlength', '60')
  await expect(duration).toHaveValue('')
  await expect(duration).toHaveAttribute('min', '1')
  await expect(duration).toHaveAttribute('max', '90')
  await expect(duration).toHaveAttribute('step', '1')
  await expect(duration).toHaveAccessibleDescription(/1.*90/)
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(320)

  await language.fill('English')
  for (const invalidDuration of ['', '0', '91', '1.5']) {
    await duration.fill(invalidDuration)
    await publish.click()
    await expect(duration).toBeFocused()
    await expect(page).toHaveURL(addSessionUrl)
    expect(await duration.evaluate(field => (field as HTMLInputElement).validity.valid)).toBe(false)
    expect(await duration.evaluate(field => (field as HTMLInputElement).validationMessage)).toMatch(/1.*90.*whole minutes/)
  }

  await duration.fill('1')
  await language.clear()
  await publish.click()
  await expect(language).toBeFocused()
  await expect(page).toHaveURL(addSessionUrl)
  await language.fill(' English ')
  await publish.click()
  const session = page.getByRole('article', { name: sessionTitle, exact: true })
  await expect(session.getByText('1 minute', { exact: true })).toBeVisible()
  await expect(session.getByText('English', { exact: true })).toBeVisible()
  await session.getByRole('link', { name: 'Collapse session', exact: true }).click()
  const summary = page.getByRole('link', { name: sessionTitle, exact: true })
  await expect(summary).not.toContainText('1 minute')
  await expect(summary).not.toContainText('English')
})

test('Alice can retry signing out from the session form and Bob can publish after signing in', async ({ page, request }) => {
  const { forumPath } = await seedForum(request, 'Research attribution')
  await page.goto('/')
  await signInFromDirectory(page)
  const account = page.getByRole('banner').getByRole('button', { name: /@alice\.example\.org/ })
  await page.goto(forumPath)
  await page.getByRole('link', { name: 'Add a session', exact: true }).click()
  await expect(page.getByLabel('Session title')).toBeVisible()
  const addSessionUrl = page.url()
  const signOut = page.getByRole('button', { name: 'Sign out', exact: true })
  await account.press('Enter')
  await expect(signOut).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(signOut).toBeHidden()
  await expect(account).toBeFocused()

  await page.route('**/api/sign-out', route => route.fulfill({
    status: 503,
    json: { message: 'The demo session could not be ended.' },
  }), { times: 1 })
  await account.press('Enter')
  await signOut.click()
  await expect(page.getByRole('alert')).toBeVisible()
  await expect(account).toBeVisible()
  await signOut.click()
  await expect(account).toHaveCount(0)
  await expect(page.getByLabel('Session title')).toHaveCount(0)
  await expect(demoAccounts(page).getByRole('button', { name: aliceAccountName, exact: true })).toBeVisible()
  await expect(page).toHaveURL(addSessionUrl)

  await demoAccounts(page).getByRole('button', { name: bobAccountName, exact: true }).click()
  await expect(page.getByRole('banner').getByRole('button', { name: /@bob\.example\.org/ })).toBeVisible()
  await expect(page).toHaveURL(addSessionUrl)
  const bobTitle = 'Crediting shared research methods'
  await page.getByLabel('Session title').fill(bobTitle)
  await page.getByRole('textbox', { name: 'Abstract' }).fill('Compare how research teams recognize shared methods.')
  await page.getByRole('spinbutton', { name: 'Estimated duration', exact: true }).fill('15')
  await page.getByRole('textbox', { name: 'Presentation language', exact: true }).fill('English')
  await page.getByRole('button', { name: 'Publish session' }).click()
  const byline = page.getByRole('article', { name: bobTitle }).getByTitle('@bob.example.org', { exact: true })
  await expect(byline.getByText('Bob', { exact: true })).toBeVisible()
})

test('open author forms preserve Alice’s drafts when another tab switches to Bob', async ({ page, request }) => {
  const { forum, forumPath } = await seedForum(request, 'Session Account Changes')
  await page.goto('/')
  await signInFromDirectory(page)
  const addSessionUrl = `${forumPath}/propose`
  const draftTitle = 'Credit for organizing research records'
  const draftAbstract = 'Compare recognition for researchers who maintain shared records.'
  await page.goto(addSessionUrl)
  const talkTitle = page.getByLabel('Session title')
  const talkAbstract = page.getByRole('textbox', { name: 'Abstract' })
  const talkDuration = page.getByRole('spinbutton', { name: 'Estimated duration', exact: true })
  const talkLanguage = page.getByRole('textbox', { name: 'Presentation language', exact: true })
  await talkTitle.fill(draftTitle)
  await talkAbstract.fill(draftAbstract)
  await talkDuration.fill('15')
  await talkLanguage.fill('English')

  const creation = await page.context().newPage()
  await creation.goto('/create-forum')
  const draftName = 'Research Recordkeeping Methods'
  const name = creation.getByLabel('Forum name')
  await name.fill(draftName)
  await creation.getByRole('button', { name: 'Create forum', exact: true }).click()
  const confirmation = creation.getByRole('dialog', { name: 'Create this forum?' })
  await expect(confirmation.getByText(draftName, { exact: true })).toBeVisible()

  const switcher = await page.context().newPage()
  await switcher.goto('/')
  const header = switcher.getByRole('banner')
  await header.getByRole('button', { name: /@alice\.example\.org/ }).click()
  await header.getByRole('button', { name: 'Sign out', exact: true }).click()
  await header.getByRole('link', { name: 'Sign in', exact: true }).click()
  await demoAccounts(switcher).getByRole('button', { name: bobAccountName, exact: true }).click()
  await expect(header.getByRole('button', { name: /@bob\.example\.org/ })).toBeVisible()

  await page.getByRole('button', { name: 'Publish session', exact: true }).click()
  await confirmation.getByRole('button', { name: 'Create forum', exact: true }).click()
  const accountChanged = /account.*chang|different account/i
  await expect(page.getByRole('alert')).toContainText(accountChanged)
  await expect(creation.getByRole('alert')).toContainText(accountChanged)
  await expect(page).toHaveURL(addSessionUrl)
  await expect(talkTitle).toHaveValue(draftTitle)
  await expect(talkAbstract).toHaveValue(draftAbstract)
  await expect(talkDuration).toHaveValue('15')
  await expect(talkLanguage).toHaveValue('English')
  await expect(name).toHaveValue(draftName)

  const talks = await request.get(`/api/forums/${forum.id}/sessions`)
  expect(await talks.json()).toEqual([])
  const savedForum = await request.get('/api/forums', { params: { name: draftName } })
  expect(await savedForum.json()).toBeNull()
})

test('a signed-out visitor can open a forum through its directory card', async ({ page }) => {
  await page.goto('/')
  const header = page.getByRole('banner')
  const directoryBanner = page.locator('.forum-banner')
  await expect(directoryBanner.getByRole('heading', { name: 'Forums', exact: true })).toBeVisible()
  const bannerBox = await directoryBanner.boundingBox()
  const headerBox = await header.boundingBox()
  expect(bannerBox?.x).toBe(0)
  expect(bannerBox?.width).toBe(await page.evaluate(() => document.documentElement.clientWidth))
  expect(bannerBox?.y).toBe(headerBox && headerBox.y + headerBox.height)

  const forum = page.getByRole('link', { name: 'Urban Bird Ecology', exact: true })
  const description = 'How birds adapt to life in cities.'
  await expect(forum).toHaveAttribute('href', '/urban-bird-ecology')
  await expect(forum).toHaveAccessibleDescription(description)
  await expect(forum).toHaveCSS('text-decoration-line', 'none')
  await expect(forum.getByText('Urban Bird Ecology', { exact: true })).toHaveCSS('text-decoration-line', 'none')
  await forum.getByText(description, { exact: true }).click()
  await expect(page).toHaveURL('/urban-bird-ecology')
  await expect(page.getByRole('main').getByText('Urban Bird Ecology', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sessions', exact: true })).toBeVisible()
  const sessions = page.getByRole('region', { name: 'Sessions', exact: true })
  await expect(sessions.getByRole('listitem')).toHaveCount(1)
  await expect(sessions.getByRole('link')).toHaveAccessibleName('Add a session')
  await expect(sessions.getByRole('button', { name: /Date/ })).toHaveCount(0)
  await expect(header.getByRole('button', { name: /@alice\.example\.org/ })).toHaveCount(0)

  await page.goBack()
  await page.getByRole('link', { name: 'Mapping the Ocean Floor', exact: true }).click()
  await expect(page).toHaveURL('/mapping-the-ocean-floor')
  await expect(sessions.getByRole('listitem').filter({ has: page.locator('time') })).toHaveCount(3)
  await expect(sessions.getByRole('button', { name: /Date/ })).toBeVisible()
})

test('empty forum and session lists show only their creation row', async ({ page, request }) => {
  const { forumPath } = await seedForum(request, 'Empty forum')
  await page.route(url => url.pathname === '/api/forums' && !url.search, route => route.fulfill({ json: [] }))
  await page.goto('/')
  const directory = page.getByRole('main')
  await expect(directory.getByRole('heading', { name: 'Forums', exact: true })).toBeVisible()
  await expect(directory.getByRole('listitem')).toHaveCount(1)
  await expect(directory.getByRole('link')).toHaveAccessibleName('Create a forum')
  await expect.soft(directory.getByText('No forums yet.', { exact: true })).toHaveCount(0)

  await page.goto(forumPath)
  const sessions = page.getByRole('region', { name: 'Sessions', exact: true })
  await expect(sessions.getByRole('listitem')).toHaveCount(1)
  await expect(sessions.getByRole('link')).toHaveAccessibleName('Add a session')
  await expect(sessions.getByText('No sessions yet.', { exact: true })).toHaveCount(0)
})

test('Alice can revise forum details before confirming a forum with no description', async ({ page }) => {
  const isForumCreation = (request: Request) => request.method() === 'POST'
    && new URL(request.url()).pathname === '/api/forums'
  let creationCount = 0
  page.on('request', request => {
    if (isForumCreation(request)) creationCount += 1
  })

  await page.goto('/')
  await signInFromDirectory(page)
  await page.getByRole('link', { name: 'Create a forum', exact: true }).click()
  const name = page.getByLabel('Forum name')
  const description = page.getByLabel('Founding description (optional)')
  const review = page.getByRole('button', { name: 'Create forum' })
  const confirmation = page.getByRole('dialog', { name: 'Create this forum?' })
  await name.fill('Research Methods Exchange')
  await description.fill(forumDescription)

  await review.click()
  await expect(confirmation).toBeVisible()
  expect(creationCount).toBe(0)
  await confirmation.getByRole('button', { name: 'Go back' }).click()
  await expect(confirmation).toBeHidden()
  await expect(name).toHaveValue('Research Methods Exchange')
  await expect(description).toHaveValue(forumDescription)
  expect(creationCount).toBe(0)

  await review.click()
  await expect(confirmation).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(confirmation).toBeHidden()
  await expect(name).toHaveValue('Research Methods Exchange')
  await expect(description).toHaveValue(forumDescription)
  expect(creationCount).toBe(0)

  await description.clear()
  await expect(description).toHaveValue('')
  await review.click()
  await expect(confirmation.getByText('Research Methods Exchange', { exact: true })).toBeVisible()
  await expect(confirmation.getByText('The founding description will stay blank.', { exact: true })).toBeVisible()
  await expect(confirmation.getByText(forumDescription, { exact: true })).toBeHidden()
  expect(creationCount).toBe(0)

  const [created] = await Promise.all([
    page.waitForResponse(response => isForumCreation(response.request())),
    confirmation.getByRole('button', { name: 'Create forum' }).click(),
  ])
  expect(created.status()).toBe(201)
  const slug = 'research-methods-exchange'
  const forumPath = `/${slug}`
  await expect(page).toHaveURL(forumPath)
  await expect(page.getByRole('region', { name: 'Sessions', exact: true }).getByRole('link')).toHaveAccessibleName('Add a session')
  const stored = await page.request.get('/api/forums', { params: { slug } })
  expect(stored.status()).toBe(200)
  const forum = await stored.json()
  expect(forum).toMatchObject({ name: 'Research Methods Exchange', slug })
  expect(forum).not.toHaveProperty('description')
  expect(creationCount).toBe(1)

  await page.getByRole('link', { name: 'Open Online Forums' }).click()
  await expect(page.getByRole('link', { name: 'Research Methods Exchange' })).toHaveAttribute('href', forumPath)
})

test('Bob can choose another forum name after a name conflict', async ({ page, request }) => {
  const existingName = 'Café Discussion'
  const { forumPath: existingPath } = await seedForum(request, existingName)
  await page.goto('/create-forum')
  await demoAccounts(page).getByRole('button', { name: bobAccountName, exact: true }).click()
  const name = page.getByLabel('Forum name')
  const description = page.getByLabel('Founding description (optional)')
  const review = page.getByRole('button', { name: 'Create forum', exact: true })
  const confirmation = page.getByRole('dialog', { name: 'Create this forum?' })
  await name.fill('  CAFE\u0301   DISCUSSION  ')
  await description.fill('Research credit and methods.')
  await review.click()
  await expect(page.getByRole('link', { name: existingName, exact: true })).toHaveAttribute('href', existingPath)
  await expect(confirmation).toBeHidden()

  const competingName = 'Discussing Research Credit'
  await name.fill(competingName)
  await review.click()
  await expect(confirmation).toBeVisible()
  const competingCreation = await request.post('/api/forums', { data: { name: competingName } })
  expect(competingCreation.status()).toBe(201)
  const competingForum : ForumView = await competingCreation.json()

  const [conflict] = await Promise.all([
    page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/forums'),
    confirmation.getByRole('button', { name: 'Create forum', exact: true }).click(),
  ])
  expect(conflict.status()).toBe(409)
  expect(await conflict.json()).toMatchObject({ message: expect.any(String), forum: competingForum })
  await expect(page.getByRole('link', { name: competingName, exact: true })).toHaveAttribute('href', `/${competingForum.slug}`)
  await expect(confirmation).toBeHidden()
  await expect(name).toBeFocused()
  await expect(description).toHaveValue('Research credit and methods.')

  const availableName = 'Discussion of Replication Credit'
  await name.fill(availableName)
  await review.click()
  await expect(confirmation.getByText(availableName, { exact: true })).toBeVisible()
  await confirmation.getByRole('button', { name: 'Create forum', exact: true }).click()
  await expect(page.getByRole('main').getByText(availableName, { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sessions', exact: true })).toBeVisible()
})

async function seedForum(
  request: APIRequestContext,
  name: string,
  talks: readonly Pick<SessionDetails, 'title' | 'abstract'>[] = [],
) {
  const signIn = await request.post('/api/sign-in', { data: { account: 'alice' } })
  expect(signIn.status()).toBe(200)
  const creation = await request.post('/api/forums', { data: { name } })
  expect(creation.status()).toBe(201)
  const forum: ForumView = await creation.json()
  const forumPath = `/${encodeURIComponent(forum.slug)}`
  const sessions: SessionDetails[] = []
  for (const talk of talks) {
    const publication = await request.post(`/api/forums/${forum.id}/sessions`, {
      data: { ...talk, format: 'talk', estimatedDurationMinutes: 15, presentationLanguage: 'English' },
    })
    expect(publication.status()).toBe(201)
    sessions.push(await publication.json())
  }
  return { forum, forumPath, sessions }
}

async function expectFocusAfter(key: string, target: Locator) {
  await target.page().keyboard.press(key)
  await expect(target).toBeFocused()
}

test('session arrows follow date order while collapsed and switch the open talk from its actions', async ({ page }) => {
  await page.goto(oceanForumPath)
  await page.getByRole('button', { name: 'Date, newest first' }).click()
  const sonar = page.getByRole('link', { name: sonarTitle })
  const map = page.getByRole('link', { name: bobTitle })
  const hand = page.getByRole('listitem').filter({ has: sonar }).getByRole('button', { name: markInterestLabel })
  await expect(hand).toBeVisible()
  await sonar.focus()
  await expectFocusAfter('ArrowUp', sonar)
  await expectFocusAfter('ArrowRight', hand)
  await expectFocusAfter('ArrowRight', hand)
  await expectFocusAfter('ArrowLeft', sonar)
  await expectFocusAfter('Tab', hand)
  await expectFocusAfter('ArrowDown', map)
  await expect(page).toHaveURL(oceanForumPath)
  const opened = page.getByRole('article', { name: bobTitle })
  const share = opened.getByRole('button', { name: 'Share' })
  await expectFocusAfter('Enter', opened.getByRole('link', { name: 'Collapse session' }))
  await expectFocusAfter('ArrowRight', opened.getByRole('button', { name: markInterestLabel }))
  await expectFocusAfter('ArrowRight', share)
  await expect(share).toHaveAttribute('aria-expanded', 'false')
  const copy = opened.getByRole('button', { name: 'Copy link' })
  await expectFocusAfter('Enter', copy)
  await expectFocusAfter('ArrowUp', copy)
  await expectFocusAfter('Escape', share)
  await expectFocusAfter('ArrowUp', page.getByRole('article', { name: sonarTitle }).getByRole('link', { name: 'Collapse session' }))
  await expect(page).toHaveURL(sonarTalkPath)
  await expectFocusAfter('ArrowDown', opened.getByRole('link', { name: 'Collapse session' }))
})

test('session arrows follow My interests from a direct link and leave editing keys alone', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 })
  await page.goto(oceanForumPath)
  await signIn(page, 'alice')
  await page.goto(`${sonarTalkPath}?interests=mine`)
  const sonar = page.getByRole('article', { name: sonarTitle })
  await expect(sonar).toBeFocused()
  await expectFocusAfter('ArrowDown', sonar)
  await expectFocusAfter('Shift+ArrowUp', sonar)
  const survey = page.getByRole('article', { name: /^Comparing multibeam surveys/ })
  const link = survey.getByRole('link', { name: 'Collapse session' })
  const edit = survey.getByRole('button', { name: 'Edit session' })
  await expectFocusAfter('ArrowUp', link)
  await expect(page).toHaveURL(/\/comparing-multibeam-surveys-.*\?interests=mine$/)
  await expect(edit).toBeVisible()
  await expectFocusAfter('ArrowLeft', link)
  await expectFocusAfter('ArrowRight', survey.getByRole('button', { name: authorInterestLabel, exact: true }))
  await expectFocusAfter('ArrowRight', edit)
  await expectFocusAfter('ArrowRight', survey.getByRole('button', { name: 'Share' }))
  await expectFocusAfter('ArrowLeft', edit)
  const title = page.getByRole('textbox', { name: 'Session title' })
  await expectFocusAfter('Enter', title)
  await expectFocusAfter('ArrowDown', title)
})

test('Charlie sorts public talks, reads them inline, and keeps his place when collapsing a linked talk', async ({ page, request }) => {
  const otherAbstract = 'Discuss how to recognize the people who curate and maintain shared datasets.'
  const { forumPath, sessions: publishedSessions } = await seedForum(request, 'Talks on Research Practice', [
    { title, abstract },
    ...Array.from({ length: 18 }, (_, index) => ({
      title: `Rewarding the work behind shared datasets ${index + 1}`,
      abstract: otherAbstract,
    })),
  ])
  const oldest = publishedSessions[0]
  const newest = publishedSessions[publishedSessions.length - 1]
  const oldestPath = `${forumPath}/${oldest.slug}`
  const newestPath = `${forumPath}/${newest.slug}`

  await page.goto(oldestPath)
  const sessions = page.getByRole('region', { name: 'Sessions', exact: true })
  const list = sessions.getByRole('list')
  const rows = list.getByRole('listitem').filter({ has: page.locator('time') })
  const lastSessionLink = sessions.getByRole('link').last()
  const oldestLink = list.getByRole('link', { name: oldest.title, exact: true })
  const newestLink = list.getByRole('link', { name: newest.title, exact: true })
  const oldestPost = list.getByRole('article', { name: oldest.title })
  const newestPost = list.getByRole('article', { name: newest.title })
  await expect(oldestPost.getByRole('heading', { name: oldest.title })).toBeInViewport()
  await expect(oldestPost.getByText(abstractOpening, { exact: false })).toBeInViewport()
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  await expect(rows.first()).toContainText(newest.title)
  await expect(rows.last()).toContainText(oldest.title)
  await expect(lastSessionLink).toHaveAccessibleName('Add a session')
  await expect(rows.first().locator('time')).toBeVisible()
  await expect(rows.first().locator('time')).toHaveAttribute('datetime', newest.publishedAt)
  await expect(rows.last().locator('time')).toHaveAttribute('datetime', oldest.publishedAt)
  await expect(list.getByText(otherAbstract, { exact: true })).toBeHidden()

  // Attributes set outside React survive updates to the same document and list nodes.
  const documentRoot = page.locator('html')
  await documentRoot.evaluate(node => node.setAttribute('data-browser-test', 'document'))
  await list.evaluate(node => node.setAttribute('data-browser-test', 'sessions'))

  const collapse = oldestPost.getByRole('link', { name: 'Collapse session' })
  await expect(collapse).toHaveAttribute('href', forumPath)
  await collapse.press('Enter')
  await expect(page).toHaveURL(forumPath)
  await expect(oldestLink).toBeFocused()
  await expect(oldestLink).toBeInViewport()
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0)
  await expect(list.getByText(abstractOpening, { exact: false })).toBeHidden()

  const dateSort = page.getByRole('button', { name: /date/i })
  await dateSort.click()
  await expect(rows.first()).toContainText(oldest.title)
  await expect(rows.last()).toContainText(newest.title)
  await expect(lastSessionLink).toHaveAccessibleName('Add a session')
  await dateSort.click()
  await expect(rows.first()).toContainText(newest.title)
  await expect(rows.last()).toContainText(oldest.title)
  await expect(lastSessionLink).toHaveAccessibleName('Add a session')

  await expect(newestLink).toHaveAttribute('href', newestPath)
  await expect(newestLink).toHaveAccessibleDescription(/@alice\.example\.org/)
  await expect(newestLink).toHaveCSS('text-decoration-line', 'none')
  await newestLink.press('Enter')
  await expect(page).toHaveURL(newestPath)
  await expect(newestPost.getByText(otherAbstract, { exact: true })).toBeVisible()
  await expect(oldestLink).toHaveAttribute('href', oldestPath)
  await oldestLink.getByText('Talk', { exact: true }).click()
  await expect(page).toHaveURL(oldestPath)
  await expect(oldestPost.getByText(abstractOpening, { exact: false })).toBeVisible()
  await expect(newestLink).toBeVisible()

  await page.goBack()
  await expect(page).toHaveURL(newestPath)
  await expect(newestPost.getByRole('heading', { name: newest.title })).toBeInViewport()
  await expect(newestPost.getByText(otherAbstract, { exact: true })).toBeInViewport()
  await page.goForward()
  await expect(page).toHaveURL(oldestPath)
  await expect(oldestPost.getByRole('heading', { name: oldest.title })).toBeInViewport()
  await expect(oldestPost.getByText(abstractOpening, { exact: false })).toBeInViewport()
  await expect(documentRoot).toHaveAttribute('data-browser-test', 'document')
  await expect(list).toHaveAttribute('data-browser-test', 'sessions')
})

test('Charlie can switch away from a slow talk and retry an unavailable talk inline', async ({ page, request }) => {
  const { forum, forumPath, sessions: [first, second] } = await seedForum(request, 'Reading Research Talks', [
    { title: 'Opening replication data', abstract: 'Repositories can publish data alongside the paper.' },
    { title: 'Writing useful replication reports', abstract: 'Editors can ask authors to document differences in methods.' },
  ])
  const firstPath = `${forumPath}/${first.slug}`
  const secondPath = `${forumPath}/${second.slug}`
  const firstEndpoint = `/api/forums/${forum.id}/sessions/${first.id}`
  const secondEndpoint = `/api/forums/${forum.id}/sessions/${second.id}`
  let releaseFirst!: () => void
  const firstHeld = new Promise<void>(resolve => { releaseFirst = resolve })
  let failSecond = true
  await page.route(url => url.pathname === firstEndpoint || url.pathname === secondEndpoint, async route => {
    if (new URL(route.request().url()).pathname === firstEndpoint) {
      const response = await route.fetch()
      await firstHeld
      return route.fulfill({ response })
    }
    if (failSecond) {
      failSecond = false
      return route.fulfill({ status: 503, json: { message: 'The session could not be loaded.' } })
    }
    return route.continue()
  })

  try {
    await page.goto(forumPath)
    const sessions = page.getByRole('region', { name: 'Sessions', exact: true })
    await Promise.all([
      page.waitForRequest(request => new URL(request.url()).pathname === firstEndpoint),
      sessions.getByRole('link', { name: first.title, exact: true }).click(),
    ])
    await expect(page).toHaveURL(firstPath)
    await sessions.getByRole('link', { name: second.title, exact: true }).click()
    await expect(page).toHaveURL(secondPath)
    await expect(sessions.getByRole('alert')).toBeVisible()
    await sessions.getByRole('button', { name: 'Try again' }).click()
    await expect(sessions.getByText(second.abstract, { exact: true })).toBeVisible()

    const firstResponse = page.waitForResponse(response => new URL(response.url()).pathname === firstEndpoint)
    releaseFirst()
    expect(await (await firstResponse).finished()).toBeNull()
    await page.evaluate(() => new Promise<void>(resolve => {
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    }))
    await expect(page).toHaveURL(secondPath)
    await expect(sessions.getByText(first.abstract, { exact: true })).toBeHidden()
    await expect(sessions.getByText(second.abstract, { exact: true })).toBeVisible()
  } finally {
    releaseFirst()
  }
})

test('Charlie opens both same-title talks and sees when an address is unavailable', async ({ page, request }) => {
  const title = 'Éthique des données'
  const { forumPath, sessions: [first, second] } = await seedForum(request, 'Café Session Links', [
    { title, abstract: 'Recording consent in shared research data.' },
    { title, abstract: 'Protecting participant privacy in published work.' },
  ])
  await page.goto(`${forumPath}/${encodeURIComponent(first.slug)}`)
  const openedTalk = page.getByRole('article', { name: title, exact: true })
  await expect(openedTalk.getByText(first.abstract, { exact: true })).toBeVisible()
  await expect(openedTalk.getByText(second.abstract, { exact: true })).toBeHidden()

  await page.goto(`${forumPath}/${encodeURIComponent(second.slug)}`)
  await expect(openedTalk.getByText(second.abstract, { exact: true })).toBeVisible()
  await expect(openedTalk.getByText(first.abstract, { exact: true })).toBeHidden()

  await page.goto(`${forumPath}/missing-talk`)
  await expect(page.getByRole('heading', { name: 'Session unavailable' })).toBeVisible()
  await expect(page.getByText('This session could not be opened.', { exact: false })).toBeVisible()

  await page.goto(`${forumPath}/missing-talk/extra`)
  await expect(page.getByRole('heading', { name: /unavailable/i })).toBeVisible()
})
