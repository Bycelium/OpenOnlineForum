import { expect, type APIRequestContext, type Browser, type Page } from '@playwright/test'
import { createServer } from 'vite'
import type { ForumView } from '../../src/ports/queries/forum_queries.ts'
import { demoApiRequest } from '../support/demo_api_request.ts'
import { closePage, test as base } from './coverage/fixtures.ts'

export const forumName = 'Rethink Scientific Incentives'
export const forumDescription = 'A place to discuss how incentives shape scientific research.'
export const aliceTitle = 'Who gets credit for replication?'
const aliceAbstract = 'Replication work can take months. Who gets credit when a team checks a published result?\n\nI’ll compare how journals and funders recognize replication work and suggest a way to credit the people who do it.'
export const bobTitle = 'Rewarding shared research data'
export const bobAbstract = 'Cleaning and documenting a dataset can take months. I’ll compare how journals and hiring committees credit the researchers who prepare reusable data, then propose a way to report those contributions in each paper.'

export async function seedForum(request: APIRequestContext, name: string, withProposal = false) {
  await expect(request.post('/api/sign-in', { data: { account: 'alice' } })).resolves.toBeOK()
  const created = await request.post('/api/forums', { data: { name, description: forumDescription } })
  expect(created.status()).toBe(201)
  const forum: ForumView = await created.json()
  if (withProposal) {
    await expect(request.post(`/api/forums/${forum.id}/proposals`, {
      data: { format: 'talk', title: aliceTitle, abstract: aliceAbstract },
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

export async function publish(page: Page, title: string, abstract: string) {
  await page.getByRole('link', { name: 'Propose a session', exact: true }).click()
  await page.getByLabel('Session title').fill(title)
  await page.getByRole('textbox', { name: 'Abstract' }).fill(abstract)
  await page.getByRole('button', { name: 'Publish proposal' }).click()
  await expect(page.getByRole('article', { name: title })).toContainText(abstract)
}

export const bobProposalPath = '/rethink-scientific-incentives/rewarding-shared-research-data'

export const test = base.extend<{ emptyForumLink: string }>({
  async emptyForumLink({ playwright }, use, testInfo) {
    const server = await createServer({
      configFile: testInfo.config.metadata.coverageConfig,
      mode: 'walkthrough',
      cacheDir: testInfo.outputPath('vite-cache'),
      server: { host: '127.0.0.1', port: 0 },
    })
    try {
      await server.listen()
      const baseURL = server.resolvedUrls?.local[0]
      if (!baseURL) throw new Error('No address for the walkthrough demo server.')
      const request = await demoApiRequest(playwright.request, baseURL)
      const forum = await seedForum(request, forumName).finally(() => request.dispose())
      await use(new URL(`/${forum.slug}`, baseURL).href)
    } finally {
      await server.close()
    }
  },
})

export async function publishFirstProposal(browser: Browser, forumLink: string) {
  const bob = await browser.newPage()
  try {
    await bob.goto(forumLink)
    await signIn(bob, 'bob')
    await publish(bob, bobTitle, bobAbstract)
  } finally {
    await closePage(bob)
  }
}
