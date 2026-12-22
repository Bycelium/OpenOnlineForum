import { expect, type Page, type TestInfo } from '@playwright/test'
import { forumPath, sessionPath } from '../../../src/app/paths.ts'
import type { Account } from '../../../src/domain/account.ts'
import type { ForumView } from '../../../src/ports/queries/forum_queries.ts'
import type { SessionDetails } from '../../../src/ports/queries/session_queries.ts'
import { closePage } from '../coverage/fixtures.ts'
import { captureWalkthrough } from './capture.ts'

export const editingExample = {
  forumName: 'Field Methods Exchange',
  forumDescription: 'Compare methods for collecting and validating data across field sites.',
  title: 'Comparing calibration across field sites',
  abstract: 'I’ll compare the calibration results our team collected at four river-monitoring sites.',
  estimatedDurationMinutes: 10,
  presentationLanguage: 'English',
}
export const revisedTitle = 'Comparing sensor calibration across field sites'
export const revisedAbstract = 'I’ll compare the calibration results our team collected at four river-monitoring sites. We tested every sensor against the same reference instrument.'
export const revisedEstimatedDurationMinutes = 12
export const revisedPresentationLanguage = 'English and French'

export async function preparePublishedTalk(page: Page, name = editingExample.forumName) {
  await page.goto('/')
  const headers = { Origin: new URL(page.url()).origin }
  const signedIn = await page.request.post('/api/sign-in', { headers, data: { account: 'alice' } })
  await expect(signedIn).toBeOK()
  const account: Account = await signedIn.json()
  const created = await page.request.post('/api/forums', {
    headers,
    data: { name, description: editingExample.forumDescription, expectedDid: account.did },
  })
  await expect(created).toBeOK()
  const forum: ForumView = await created.json()
  const published = await page.request.post(`/api/forums/${forum.id}/sessions`, {
    headers,
    data: {
      format: 'talk', title: editingExample.title, abstract: editingExample.abstract, expectedDid: account.did,
      estimatedDurationMinutes: editingExample.estimatedDurationMinutes, presentationLanguage: editingExample.presentationLanguage,
    },
  })
  await expect(published).toBeOK()
  const talk: SessionDetails = await published.json()
  const talkPath = sessionPath(forum.slug, talk.slug)
  await page.goto(talkPath)
  await expect(page.getByRole('article', { name: talk.title })).toContainText(talk.abstract)
  return { talk, talkPath, forumPath: forumPath(forum.slug) }
}

export async function signOutAlice(page: Page) {
  await page.getByRole('button', { name: 'Profile for @alice.example.org' }).click()
  await page.getByRole('button', { name: 'Sign out', exact: true }).click()
  await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible()
}

export async function clarifyWhatASharedSessionWillCover(
  page: Page,
  testInfo: TestInfo,
  beforeCharlieOpensLink?: (publication: Awaited<ReturnType<typeof preparePublishedTalk>>) => Promise<void>,
) {
  const publication = await preparePublishedTalk(page)
  const originalTalk = page.getByRole('article', { name: editingExample.title, exact: true })
  await expect(originalTalk.getByText('10 minutes', { exact: true })).toBeVisible()
  await expect(originalTalk.getByText(editingExample.presentationLanguage, { exact: true })).toBeVisible()
  const edit = page.getByRole('button', { name: 'Edit session', exact: true })
  await expect(edit).toBeVisible()
  await expect(edit).toHaveAttribute('title', 'Edit session')
  await expect(edit.locator('svg')).toBeVisible()
  await captureWalkthrough(page, 'open_session_to_edit', testInfo)
  await edit.click()
  const editor = page.getByRole('article', { name: 'Edit session', exact: true })
  const title = editor.getByRole('textbox', { name: 'Session title' })
  const abstract = editor.getByRole('textbox', { name: 'Abstract' })
  const duration = editor.getByRole('spinbutton', { name: 'Estimated duration', exact: true })
  const language = editor.getByRole('textbox', { name: 'Presentation language', exact: true })
  await expect(editor.getByRole('heading', { name: editingExample.title, exact: true })).toHaveCount(0)
  await expect(editor.getByRole('button', { name: 'Share', exact: true })).toHaveCount(0)
  await expect(editor.getByRole('link', { name: 'Collapse session', exact: true })).toHaveCount(0)
  await expect(editor.getByText('@alice.example.org', { exact: true })).toBeVisible()
  await expect(editor.locator('time').first()).toHaveAttribute('datetime', publication.talk.publishedAt)
  await expect(title).toHaveValue(editingExample.title)
  await expect(abstract).toHaveValue(editingExample.abstract)
  await expect(duration).toHaveValue(String(editingExample.estimatedDurationMinutes))
  await expect(language).toHaveValue(editingExample.presentationLanguage)
  await title.fill(revisedTitle)
  await abstract.fill(revisedAbstract)
  await duration.fill(String(revisedEstimatedDurationMinutes))
  await language.fill(revisedPresentationLanguage)
  await captureWalkthrough(page, 'edit_session', testInfo)
  await editor.getByRole('button', { name: 'Save changes', exact: true }).click()

  const editedTalk = page.getByRole('article', { name: revisedTitle, exact: true })
  await expect(editedTalk).toContainText(revisedAbstract)
  await expect(editedTalk.getByText(`${revisedEstimatedDurationMinutes} minutes`, { exact: true })).toBeVisible()
  await expect(editedTalk.getByText(revisedPresentationLanguage, { exact: true })).toBeVisible()
  await expect(page).toHaveURL(publication.talkPath)
  await expect(page).toHaveTitle(`${revisedTitle} | Open Online Forums`)
  await expect(editedTalk.locator('time').first()).toHaveAttribute('datetime', publication.talk.publishedAt)
  await expect(editedTalk.getByText(/^Edited /)).toBeVisible()

  await signOutAlice(page)
  await expect(edit).toHaveCount(0)
  await beforeCharlieOpensLink?.(publication)

  const charlie = await page.context().newPage()
  try {
    await charlie.goto(publication.talkPath)
    const publicTalk = charlie.getByRole('article', { name: revisedTitle, exact: true })
    await expect(publicTalk).toContainText(revisedAbstract)
    await expect(publicTalk.getByText(`${revisedEstimatedDurationMinutes} minutes`, { exact: true })).toBeVisible()
    await expect(publicTalk.getByText(revisedPresentationLanguage, { exact: true })).toBeVisible()
    const byline = publicTalk.getByTitle('@alice.example.org', { exact: true })
    await expect(byline.getByText('Alice', { exact: true })).toBeVisible()
    await expect.poll(() => byline.locator('img').evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0)
    await expect(publicTalk.locator('time').first()).toHaveAttribute('datetime', publication.talk.publishedAt)
    await expect(publicTalk.getByText(/^Edited /)).toBeVisible()
    await expect(charlie.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible()
    await expect(publicTalk.getByRole('button', { name: 'Edit session', exact: true })).toHaveCount(0)
    await captureWalkthrough(charlie, 'read_edited_session', testInfo)
  } finally {
    await closePage(charlie)
  }
}
