import { expect, type APIRequestContext, type Page, type Request } from '@playwright/test'
import { closePage, test } from './coverage/fixtures.ts'
import type { Forum } from '../../src/domain/forum.ts'
import type { Session } from '../../src/domain/session.ts'
import { captureWalkthrough } from './walkthrough/capture.ts'

const forumName = 'Rethink Scientific Incentives'
const forumDescription = 'A place to discuss how incentives shape scientific research.'
const title = 'Who gets credit for replication?'
const abstractOpening = 'Replication work can take months. Who gets credit when a team checks a published result?'
const abstractClosing = 'I’ll compare how journals and funders recognize replication work and suggest a way to credit the people who do it.'
const abstract = `${abstractOpening}\n\n${abstractClosing}`
const clipboardPermissions = ['clipboard-read', 'clipboard-write']
const aliceAccountName = 'Alice @alice.example.org'
const bobAccountName = 'Bob @bob.example.org'

function demoAccounts(page: Page) {
  return page.getByRole('region', { name: 'Demo accounts', exact: true })
}

async function signInFromDirectory(page: Page) {
  const header = page.getByRole('banner')
  await header.getByRole('link', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL('/sign-in')
  await demoAccounts(page).getByRole('button', { name: aliceAccountName, exact: true }).click()
  await expect(page).toHaveURL('/')
  await expect(header.getByRole('button', { name: /@alice\.example\.org/ })).toBeVisible()
}

test('Alice sends a talk proposal link that Charlie can open and copy while signed out', {
  tag: '@walkthrough',
}, async ({ page: alice }, testInfo) => {
  await alice.context().grantPermissions(clipboardPermissions)
  await alice.goto('/')
  await expect(alice.getByRole('link', { name: 'Open Online Forums', exact: true })).toBeVisible()
  const aliceHeader = alice.getByRole('banner')
  const account = aliceHeader.getByRole('button', { name: /@alice\.example\.org/ })
  const directory = alice.getByRole('main')
  await expect(directory.getByRole('heading', { name: 'Forums', exact: true })).toBeVisible()
  const ocean = directory.getByRole('link', { name: 'Mapping the Ocean Floor', exact: true })
  const birds = directory.getByRole('link', { name: 'Urban Bird Ecology', exact: true })
  await expect(ocean.or(birds).first()).toHaveAccessibleName('Mapping the Ocean Floor')
  await expect(ocean).toHaveAttribute('href', '/mapping-the-ocean-floor')
  await expect(birds).toHaveAttribute('href', '/urban-bird-ecology')
  await expect(directory.getByText('How researchers chart the seafloor and share bathymetric data.')).toBeVisible()
  await expect(directory.getByText('How birds adapt to life in cities.')).toBeVisible()
  const signIn = aliceHeader.getByRole('link', { name: 'Sign in', exact: true })
  const createForum = directory.getByRole('link', { name: 'Create a forum', exact: true })
  await expect(signIn).toHaveAttribute('href', '/sign-in')
  await expect(aliceHeader.getByText(/Alice|Bob|Demo accounts/)).toHaveCount(0)
  const forumLinks = directory.getByRole('list').getByRole('link')
  await expect(forumLinks.or(createForum).last()).toHaveAccessibleName('Create a forum')
  await captureWalkthrough(alice, 'browse_forums', testInfo)

  await ocean.click()
  await expect(alice).toHaveURL('/mapping-the-ocean-floor')
  const oceanSessions = alice.getByRole('region', { name: 'Sessions', exact: true })
  const datedTalks = oceanSessions.getByRole('link').filter({ has: alice.locator('time') })
  await expect(datedTalks).toHaveCount(3)
  await expect(datedTalks.locator('time')).toHaveText(['13 Dec 2026', '8 Dec 2026', '2 Dec 2026'])
  await captureWalkthrough(alice, 'browse_sessions', testInfo)
  await aliceHeader.getByRole('link', { name: 'Open Online Forums', exact: true }).click()
  await expect(alice).toHaveURL('/')

  await createForum.click()
  await expect(alice).toHaveURL('/create-forum')
  await expect(alice.getByRole('heading', { name: 'Sign in to create a forum' })).toBeVisible()
  await expect(alice.getByLabel('Forum name')).toHaveCount(0)
  const accounts = demoAccounts(alice)
  await expect(accounts.getByRole('button')).toHaveCount(2)
  await expect(accounts.getByRole('button', { name: bobAccountName, exact: true })).toBeVisible()
  await expect(accounts.getByRole('button', { name: /Charlie/ })).toHaveCount(0)
  const aliceAccount = accounts.getByRole('button', { name: aliceAccountName, exact: true })
  await expect(aliceAccount).toBeVisible()
  await captureWalkthrough(alice, 'sign_in', testInfo)
  await aliceAccount.click()
  await expect(alice).toHaveURL('/create-forum')
  await expect(account).toBeVisible()
  await alice.getByLabel('Forum name').fill(forumName)
  await alice.getByLabel('Founding description (optional)').fill(forumDescription)
  await captureWalkthrough(alice, 'create_forum', testInfo)
  await alice.getByRole('button', { name: 'Create forum', exact: true }).click()
  const confirmation = alice.getByRole('dialog', { name: 'Create this forum?' })
  await expect(confirmation).toBeVisible()
  await expect(confirmation.getByText(forumName, { exact: true })).toBeVisible()
  await expect(confirmation.getByText(forumDescription, { exact: true })).toBeVisible()
  await expect(confirmation).toContainText(/permanent|(?:cannot|can['’]t) (?:change|be changed)/i)
  await captureWalkthrough(alice, 'confirm_forum', testInfo)
  await confirmation.getByRole('button', { name: 'Create forum' }).click()

  const forumPath = '/rethink-scientific-incentives'
  await expect(alice).toHaveURL(forumPath)
  await expect(account).toBeVisible()
  await expect(alice.getByText(forumName, { exact: true })).toBeVisible()
  const sessions = alice.getByRole('region', { name: 'Sessions', exact: true })
  const propose = sessions.getByRole('link', { name: 'Propose a session', exact: true })
  await expect(sessions.getByRole('listitem')).toHaveCount(1)
  await expect(sessions.getByText('No sessions yet.', { exact: true })).toHaveCount(0)
  await expect(propose).toHaveAttribute('href', `${forumPath}/propose`)
  await captureWalkthrough(alice, 'empty_forum', testInfo)

  await propose.click()
  await expect(alice).toHaveURL(`${forumPath}/propose`)
  await alice.getByLabel('Session title').fill(title)
  await alice.getByRole('textbox', { name: 'Abstract' }).fill(abstract)
  await expect(alice.getByRole('radio')).toHaveCount(0)
  await captureWalkthrough(alice, 'propose_talk', testInfo)
  await alice.getByRole('button', { name: 'Publish proposal' }).click()

  const alicePost = alice.getByRole('article', { name: title })
  await expect(alicePost.getByRole('heading', { name: title })).toBeVisible()
  await expect(account).toBeVisible()
  await alicePost.getByRole('button', { name: 'Share', exact: true }).click()
  await alicePost.getByRole('button', { name: 'Copy link', exact: true }).click()
  await expect.poll(() => alice.evaluate(() => navigator.clipboard.readText())).toBe(alice.url())
  const link = await alice.evaluate(() => navigator.clipboard.readText())
  expect(new URL(link).pathname).toBe('/rethink-scientific-incentives/who-gets-credit-for-replication')

  await account.click()
  await expect(alice.getByText(/^Signed in as\s*@alice\.example\.org$/)).toBeVisible()
  const signOut = alice.getByRole('button', { name: 'Sign out', exact: true })
  await expect(signOut).toBeVisible()
  await captureWalkthrough(alice, 'sign_out', testInfo)
  await signOut.click()
  await expect(alice).toHaveURL(link)
  await expect(account).toHaveCount(0)
  await expect(alicePost.getByRole('heading', { name: title })).toBeVisible()
  expect(await (await alice.request.get('/api/session')).json()).toBeNull()

  const charlie = await alice.context().newPage()
  try {
    await charlie.goto(link)
    await expect(charlie).toHaveURL(link)
    expect(await (await charlie.request.get('/api/session')).json()).toBeNull()
    const pageContent = charlie.getByRole('main')
    await expect(pageContent.getByText(forumName, { exact: true })).toBeVisible()
    await expect(pageContent.getByText(forumDescription, { exact: true })).toBeVisible()
    const post = pageContent.getByRole('article', { name: title })
    await expect(post.getByRole('heading', { name: title })).toBeVisible()
    await expect(post.getByText('Talk', { exact: true })).toBeVisible()
    await expect(post.getByText('@alice.example.org', { exact: true })).toBeVisible()
    await expect(post.locator('time')).toBeVisible()
    await expect(post.getByText(abstractOpening, { exact: false })).toBeVisible()
    await expect(post.getByText(abstractClosing, { exact: false })).toBeVisible()
    const charlieHeader = charlie.getByRole('banner')
    await expect(charlieHeader.getByRole('button', { name: /@(alice|bob)\.example\.org/ })).toHaveCount(0)
    await expect(charlieHeader.getByText(/Alice|Bob|Demo accounts/)).toHaveCount(0)
    const copyLink = post.getByRole('button', { name: 'Copy link', exact: true })
    await expect(copyLink).toBeHidden()
    await post.getByRole('button', { name: 'Share', exact: true }).click()
    await expect(copyLink).toBeVisible()
    await captureWalkthrough(charlie, 'read_proposal', testInfo)

    await charlie.evaluate(() => navigator.clipboard.writeText(''))
    await copyLink.click()
    await expect.poll(() => charlie.evaluate(() => navigator.clipboard.readText())).toBe(link)
  } finally {
    await closePage(charlie)
  }
})

test('Alice can retry signing out from the proposal form and Bob can publish after signing in', async ({ page, request }) => {
  const { forumPath } = await seedForum(request, 'Research attribution')
  await page.goto('/')
  await signInFromDirectory(page)
  const account = page.getByRole('banner').getByRole('button', { name: /@alice\.example\.org/ })
  await page.goto(forumPath)
  await page.getByRole('link', { name: 'Propose a session', exact: true }).click()
  await expect(page.getByLabel('Session title')).toBeVisible()
  const proposeUrl = page.url()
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
  await expect(page).toHaveURL(proposeUrl)

  await demoAccounts(page).getByRole('button', { name: bobAccountName, exact: true }).click()
  await expect(page.getByRole('banner').getByRole('button', { name: /@bob\.example\.org/ })).toBeVisible()
  await expect(page).toHaveURL(proposeUrl)
  const bobTitle = 'Crediting shared research methods'
  await page.getByLabel('Session title').fill(bobTitle)
  await page.getByRole('textbox', { name: 'Abstract' }).fill('Compare how research teams recognize shared methods.')
  await page.getByRole('button', { name: 'Publish proposal' }).click()
  await expect(page.getByRole('article', { name: bobTitle }).getByText('@bob.example.org', { exact: true })).toBeVisible()
})

test('open author forms preserve Alice’s drafts when another tab switches to Bob', async ({ page, request }) => {
  const { forum, forumPath } = await seedForum(request, 'Session Account Changes')
  await page.goto('/')
  await signInFromDirectory(page)
  const proposePath = `${forumPath}/propose`
  const draftTitle = 'Credit for organizing research records'
  const draftAbstract = 'Compare recognition for researchers who maintain shared records.'
  await page.goto(proposePath)
  const talkTitle = page.getByLabel('Session title')
  const talkAbstract = page.getByRole('textbox', { name: 'Abstract' })
  await talkTitle.fill(draftTitle)
  await talkAbstract.fill(draftAbstract)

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

  await page.getByRole('button', { name: 'Publish proposal', exact: true }).click()
  await confirmation.getByRole('button', { name: 'Create forum', exact: true }).click()
  const accountChanged = /account.*chang|different account/i
  await expect(page.getByRole('alert')).toContainText(accountChanged)
  await expect(creation.getByRole('alert')).toContainText(accountChanged)
  await expect(page).toHaveURL(proposePath)
  await expect(talkTitle).toHaveValue(draftTitle)
  await expect(talkAbstract).toHaveValue(draftAbstract)
  await expect(name).toHaveValue(draftName)

  const talks = await request.get(`/api/forums/${forum.id}/proposals`)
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
  await expect(sessions.getByRole('link')).toHaveAccessibleName('Propose a session')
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
  await expect(sessions.getByRole('link')).toHaveAccessibleName('Propose a session')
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
  await expect(page.getByRole('region', { name: 'Sessions', exact: true }).getByRole('link')).toHaveAccessibleName('Propose a session')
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
  const competingForum: Forum = await competingCreation.json()

  const [conflict] = await Promise.all([
    page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/api/forums'),
    confirmation.getByRole('button', { name: 'Create forum', exact: true }).click(),
  ])
  expect(conflict.status()).toBe(409)
  expect(await conflict.json()).toMatchObject({ message: expect.any(String), forum: competingForum })
  await expect(page.getByRole('link', { name: competingName, exact: true })).toHaveAttribute('href', `/${competingForum.slug}`)
  await expect(confirmation).toBeHidden()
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
  talks: readonly Pick<Session, 'title' | 'abstract'>[] = [],
) {
  const signIn = await request.post('/api/sign-in', { data: { account: 'alice' } })
  expect(signIn.status()).toBe(200)
  const creation = await request.post('/api/forums', { data: { name } })
  expect(creation.status()).toBe(201)
  const forum: Forum = await creation.json()
  const forumPath = `/${encodeURIComponent(forum.slug)}`
  const proposals: Session[] = []
  for (const talk of talks) {
    const publication = await request.post(`/api/forums/${forum.id}/proposals`, { data: { ...talk, format: 'talk' } })
    expect(publication.status()).toBe(201)
    proposals.push(await publication.json())
  }
  return { forum, forumPath, proposals }
}

test('Charlie sorts public talks, reads them inline, and keeps his place when collapsing a linked talk', async ({ page, request }) => {
  const otherAbstract = 'Discuss how to recognize the people who curate and maintain shared datasets.'
  const { forumPath, proposals } = await seedForum(request, 'Talks on Research Practice', [
    { title, abstract },
    ...Array.from({ length: 18 }, (_, index) => ({
      title: `Rewarding the work behind shared datasets ${index + 1}`,
      abstract: otherAbstract,
    })),
  ])
  const oldest = proposals[0]
  const newest = proposals[proposals.length - 1]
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
  await expect(lastSessionLink).toHaveAccessibleName('Propose a session')
  await expect(rows.first().locator('time')).toBeVisible()
  await expect(rows.first().locator('time')).toHaveAttribute('datetime', newest.publishedAt)
  await expect(rows.last().locator('time')).toHaveAttribute('datetime', oldest.publishedAt)
  await expect(list.getByText(otherAbstract, { exact: true })).toBeHidden()

  // Attributes set outside React survive updates to the same document and list nodes.
  const documentRoot = page.locator('html')
  await documentRoot.evaluate(node => node.setAttribute('data-browser-test', 'document'))
  await list.evaluate(node => node.setAttribute('data-browser-test', 'proposals'))

  const collapse = oldestPost.getByRole('link', { name: 'Collapse proposal' })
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
  await expect(lastSessionLink).toHaveAccessibleName('Propose a session')
  await dateSort.click()
  await expect(rows.first()).toContainText(newest.title)
  await expect(rows.last()).toContainText(oldest.title)
  await expect(lastSessionLink).toHaveAccessibleName('Propose a session')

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
  await expect(list).toHaveAttribute('data-browser-test', 'proposals')
})

test('Charlie can switch away from a slow talk and retry an unavailable talk inline', async ({ page, request }) => {
  const { forum, forumPath, proposals: [first, second] } = await seedForum(request, 'Reading Research Talks', [
    { title: 'Opening replication data', abstract: 'Repositories can publish data alongside the paper.' },
    { title: 'Writing useful replication reports', abstract: 'Editors can ask authors to document differences in methods.' },
  ])
  const firstPath = `${forumPath}/${first.slug}`
  const secondPath = `${forumPath}/${second.slug}`
  const firstEndpoint = `/api/forums/${forum.id}/proposals/${first.id}`
  const secondEndpoint = `/api/forums/${forum.id}/proposals/${second.id}`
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
      return route.fulfill({ status: 503, json: { message: 'The proposal could not be loaded.' } })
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
  const { forumPath, proposals: [first, second] } = await seedForum(request, 'Café Session Links', [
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
  await expect(page.getByRole('heading', { name: 'Proposal unavailable' })).toBeVisible()
  await expect(page.getByText('This proposal could not be opened.', { exact: false })).toBeVisible()

  await page.goto(`${forumPath}/missing-talk/extra`)
  await expect(page.getByRole('heading', { name: /unavailable/i })).toBeVisible()
})
