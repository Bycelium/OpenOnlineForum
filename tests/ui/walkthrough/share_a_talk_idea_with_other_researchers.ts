import { expect, type Page, type TestInfo } from '@playwright/test'
import { closePage } from '../coverage/fixtures.ts'
import { aliceEstimatedDurationMinutes, alicePresentationLanguage, forumDescription, forumName } from '../forum_updates_fixtures.ts'
import { captureWalkthrough } from './capture.ts'

export const title = 'Who gets credit for replication?'
export const abstractOpening = 'Replication work can take months. Who gets credit when a team checks a published result?'
const abstractClosing = 'I’ll compare how journals and funders recognize replication work and suggest a way to credit the people who do it.'
export const abstract = `${abstractOpening}\n\n${abstractClosing}`
const clipboardPermissions = ['clipboard-read', 'clipboard-write']
export const aliceAccountName = 'Alice @alice.example.org'
export const bobAccountName = 'Bob @bob.example.org'

export function demoAccounts(page: Page) {
  return page.getByRole('region', { name: 'Demo accounts', exact: true })
}

export async function shareATalkIdeaWithOtherResearchers(
  alice: Page,
  testInfo: TestInfo,
  beforeCharlieOpensLink?: (link: string) => Promise<void>,
) {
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
  const addSession = sessions.getByRole('link', { name: 'Add a session', exact: true })
  await expect(sessions.getByRole('listitem')).toHaveCount(1)
  await expect(sessions.getByText('No sessions yet.', { exact: true })).toHaveCount(0)
  await expect(addSession).toHaveAttribute('href', `${forumPath}/propose`)
  await captureWalkthrough(alice, 'empty_forum', testInfo)

  await addSession.click()
  await expect(alice).toHaveURL(`${forumPath}/propose`)
  await expect(alice.getByRole('heading', { name: 'Add a session', exact: true })).toBeVisible()
  await alice.getByLabel('Session title').fill(title)
  await alice.getByRole('textbox', { name: 'Abstract' }).fill(abstract)
  await alice.getByRole('spinbutton', { name: 'Estimated duration', exact: true }).fill(String(aliceEstimatedDurationMinutes))
  await alice.getByRole('textbox', { name: 'Presentation language', exact: true }).fill(alicePresentationLanguage)
  await expect(alice.getByRole('radio')).toHaveCount(0)
  await captureWalkthrough(alice, 'publish_talk', testInfo)
  await alice.getByRole('button', { name: 'Publish session', exact: true }).click()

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

  await beforeCharlieOpensLink?.(link)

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
    const byline = post.getByTitle('@alice.example.org', { exact: true })
    await expect(byline.getByText('Alice', { exact: true })).toBeVisible()
    const avatar = byline.locator('img')
    await expect(avatar).toBeVisible()
    await expect.poll(() => avatar.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
    await expect(post.getByRole('link', { name: 'Collapse session', exact: true })).toHaveAccessibleDescription(/Published by Alice \(@alice\.example\.org\)/)
    await expect(post.locator('time')).toBeVisible()
    await expect(post.getByText(abstractOpening, { exact: false })).toBeVisible()
    await expect(post.getByText(abstractClosing, { exact: false })).toBeVisible()
    await expect(post.getByText('Estimated duration', { exact: true })).toBeVisible()
    await expect(post.getByText(`${aliceEstimatedDurationMinutes} minutes`, { exact: true })).toBeVisible()
    await expect(post.getByText('Presentation language', { exact: true })).toBeVisible()
    await expect(post.getByText(alicePresentationLanguage, { exact: true })).toBeVisible()
    const charlieHeader = charlie.getByRole('banner')
    await expect(charlieHeader.getByRole('button', { name: /@(alice|bob)\.example\.org/ })).toHaveCount(0)
    await expect(charlieHeader.getByText(/Alice|Bob|Demo accounts/)).toHaveCount(0)
    const copyLink = post.getByRole('button', { name: 'Copy link', exact: true })
    await expect(copyLink).toBeHidden()
    await post.getByRole('button', { name: 'Share', exact: true }).click()
    await expect(copyLink).toBeVisible()
    await captureWalkthrough(charlie, 'read_session', testInfo)

    await charlie.evaluate(() => navigator.clipboard.writeText(''))
    await copyLink.click()
    await expect.poll(() => charlie.evaluate(() => navigator.clipboard.readText())).toBe(link)
  } finally {
    await closePage(charlie)
  }
}
