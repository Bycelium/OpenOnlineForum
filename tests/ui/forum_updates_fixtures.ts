import { expect, type APIRequestContext, type Browser, type Page } from '@playwright/test'
import type { ForumView } from '../../src/ports/queries/forum_queries.ts'
import { demoApiRequest } from '../support/demo_api_request.ts'
import { closePage } from './coverage/fixtures.ts'
import { test as base } from './isolated_demo.ts'

export const forumName = 'Rethink Scientific Incentives'
export const forumDescription = 'A place to discuss how incentives shape scientific research.'
export const aliceTitle = 'Who gets credit for replication?'
export const aliceEstimatedDurationMinutes = 15
export const alicePresentationLanguage = 'English'
const aliceAbstract = 'Replication work can take months. Who gets credit when a team checks a published result?\n\nI’ll compare how journals and funders recognize replication work and suggest a way to credit the people who do it.'
export const bobTitle = 'Rewarding shared research data'
export const bobEstimatedDurationMinutes = 5
export const bobPresentationLanguage = 'French'
export const bobAbstract = 'Cleaning and documenting a dataset can take months. I’ll compare how journals and hiring committees credit the researchers who prepare reusable data, then propose a way to report those contributions in each paper.'

export async function seedForum(request: APIRequestContext, name: string, withSession = false) {
  await expect(request.post('/api/sign-in', { data: { account: 'alice' } })).resolves.toBeOK()
  const created = await request.post('/api/forums', { data: { name, description: forumDescription } })
  expect(created.status()).toBe(201)
  const forum: ForumView = await created.json()
  if (withSession) {
    await expect(request.post(`/api/forums/${forum.id}/sessions`, {
      data: {
        format: 'talk', title: aliceTitle, abstract: aliceAbstract,
        estimatedDurationMinutes: aliceEstimatedDurationMinutes, presentationLanguage: alicePresentationLanguage,
      },
    })).resolves.toBeOK()
  }
  await expect(request.post('/api/sign-out')).resolves.toBeOK()
  return forum
}

export async function signIn(page: Page, name: 'alice' | 'bob') {
  await page.getByRole('link', { name: 'Sign in', exact: true }).click()
  await page.getByRole('button', {
    name: `${name === 'alice' ? 'Alice' : 'Bob'} @${name}.example.org`,
    exact: true,
  }).click()
  await expect(page.getByRole('button', { name: `Profile for @${name}.example.org` })).toBeVisible()
}

export async function publish(page: Page, talk: {
  title: string
  abstract: string
  estimatedDurationMinutes: number
  presentationLanguage: string
}) {
  await page.getByRole('link', { name: 'Add a session', exact: true }).click()
  await page.getByLabel('Session title').fill(talk.title)
  await page.getByRole('textbox', { name: 'Abstract' }).fill(talk.abstract)
  await page.getByRole('spinbutton', { name: 'Estimated duration', exact: true }).fill(String(talk.estimatedDurationMinutes))
  await page.getByRole('textbox', { name: 'Presentation language', exact: true }).fill(talk.presentationLanguage)
  await page.getByRole('button', { name: 'Publish session' }).click()
  await expect(page.getByRole('article', { name: talk.title })).toContainText(talk.abstract)
}

export const bobSessionPath = '/rethink-scientific-incentives/rewarding-shared-research-data'

export const test = base.extend<{ emptyForumLink: string }>({
  async emptyForumLink({ playwright, demoOrigin }, use) {
    const request = await demoApiRequest(playwright.request, demoOrigin)
    const forum = await seedForum(request, forumName).finally(() => request.dispose())
    await use(new URL(`/${forum.slug}`, demoOrigin).href)
  },
})

export async function publishFirstSession(browser: Browser, forumLink: string) {
  const bob = await browser.newPage()
  try {
    await bob.goto(forumLink)
    await signIn(bob, 'bob')
    await publish(bob, {
      title: bobTitle, abstract: bobAbstract,
      estimatedDurationMinutes: bobEstimatedDurationMinutes, presentationLanguage: bobPresentationLanguage,
    })
  } finally {
    await closePage(bob)
  }
}
