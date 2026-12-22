import { expect } from '@playwright/test'
import { demoApiRequest } from '../support/demo_api_request.ts'
import { bobAbstract, bobEstimatedDurationMinutes, bobPresentationLanguage, bobTitle, forumName, seedForum } from '../ui/forum_updates_fixtures.ts'
import { subscribeToForumEmails } from '../ui/walkthrough/subscribe_to_forum_emails.ts'
import { forumCollection, readFromPds, talkCollection, test } from './pds_fixtures.ts'

test('Charlie opens Bob’s PDS-backed talk from a simulated digest, unsubscribes, and rejoins', async ({ browser, page, playwright, pdsSite }, testInfo) => {
  const { pds, origin } = pdsSite
  const request = await demoApiRequest(playwright.request, origin)
  const forum = await seedForum(request, forumName).finally(() => request.dispose())
  await subscribeToForumEmails(browser, page, new URL(`/${forum.slug}`, origin).href, testInfo)

  const repo = await readFromPds<{ collections: string[] }>(pds, 'describeRepo', {})
  expect(repo.collections.sort()).toEqual([forumCollection, talkCollection].sort())
  for (const author of [pds.accounts.alice, pds.accounts.bob]) {
    const { collections } = await readFromPds<{ collections: string[] }>(pds, 'describeRepo', { repo: author.did })
    expect(collections).not.toContain(forumCollection)
    expect(collections).not.toContain(talkCollection)
  }

  const { records: talks } = await readFromPds<{ records: { value: Record<string, unknown> }[] }>(
    pds, 'listRecords', { collection: talkCollection },
  )
  const forumUri = `at://${pds.repoDid}/${forumCollection}/${forum.id}`
  const forumTalks = talks.filter(({ value }) => value.forum === forumUri)
  expect(forumTalks).toHaveLength(1)
  expect(forumTalks[0].value).toEqual({
    $type: talkCollection,
    forum: forumUri,
    slug: 'rewarding-shared-research-data',
    title: bobTitle,
    abstract: bobAbstract,
    estimatedDurationMinutes: bobEstimatedDurationMinutes,
    presentationLanguage: bobPresentationLanguage,
    author: pds.accounts.bob,
    publishedAt: expect.any(String),
    publicationOrder: 1,
  })
  const { value: forumRecord } = await readFromPds<{ value: unknown }>(
    pds, 'getRecord', { collection: forumCollection, rkey: forum.id },
  )
  expect(forumRecord).toEqual({
    $type: forumCollection, slug: forum.slug, name: forum.name,
    description: forum.description, createdBy: pds.accounts.alice,
  })
})
