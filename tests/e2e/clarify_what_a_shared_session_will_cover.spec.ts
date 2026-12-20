import { expect } from '@playwright/test'
import {
  clarifyWhatASharedSessionWillCover, revisedAbstract, revisedEstimatedDurationMinutes, revisedPresentationLanguage, revisedTitle,
} from '../ui/walkthrough/clarify_what_a_shared_session_will_cover.ts'
import { readFromPds, talkCollection, test } from './pds_fixtures.ts'

test('Charlie reads the saved edit after the app reloads from the local PDS', async ({ page, pdsSite }, testInfo) => {
  await clarifyWhatASharedSessionWillCover(page, testInfo, async ({ talk }) => {
    const record = await readFromPds(pdsSite.pds, 'getRecord', { collection: talkCollection, rkey: talk.id })
    expect(record).toMatchObject({
      value: {
        title: revisedTitle, abstract: revisedAbstract, slug: talk.slug,
        estimatedDurationMinutes: revisedEstimatedDurationMinutes, presentationLanguage: revisedPresentationLanguage,
        author: talk.author, publishedAt: talk.publishedAt, editedAt: expect.any(String),
      },
    })
    await pdsSite.restartApp()
  })
})
