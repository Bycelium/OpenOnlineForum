import { expect } from '@playwright/test'
import { signIn } from '../ui/forum_updates_fixtures.ts'
import { findTheSessionsIWantToAttend, sonarTalkPath, sonarTitle } from '../ui/walkthrough/find_the_sessions_i_want_to_attend.ts'
import { readFromPds, talkCollection, test } from './pds_fixtures.ts'

const bookmarkCollection = 'org.example.openonlineforums.bookmark'

test('Bob’s public bookmark survives a restart and removes cleanly from his PDS', async ({ page, pdsSite }, testInfo) => {
  const { pds } = pdsSite
  const publicTalks = await readFromPds<{ records: { uri: string; value: { title: string } }[] }>(
    pds, 'listRecords', { collection: talkCollection },
  )
  const talk = publicTalks.records.find(record => record.value.title === sonarTitle)!
  expect(talk).toBeDefined()

  async function bookmarks() {
    return readFromPds<{ records: unknown[] }>(pds, 'listRecords', { repo: pds.accounts.bob.did, collection: bookmarkCollection })
  }

  await findTheSessionsIWantToAttend(page, testInfo, {
    async afterMark() {
      expect((await bookmarks()).records).toEqual([
        expect.objectContaining({
          uri: `at://${pds.accounts.bob.did}/${bookmarkCollection}/${talk.uri.split('/').at(-1)}`,
          value: { $type: bookmarkCollection, session: talk.uri },
        }),
      ])
      await pdsSite.restartApp()
      await page.goto(sonarTalkPath)
      await signIn(page, 'bob')
    },
    async afterRemove() {
      expect((await bookmarks()).records).toEqual([])
      await pdsSite.restartApp()
      await page.goto(sonarTalkPath)
      const article = page.getByRole('article', { name: sonarTitle, exact: true })
      await expect(article.getByLabel('1 interested', { exact: true })).toBeVisible()
    },
  })
})
