import { expect } from '@playwright/test'
import { parseProposalPath } from '../../src/app/paths.ts'
import type { ForumView } from '../../src/ports/queries/forum_queries.ts'
import type { ProposalSummary } from '../../src/ports/queries/proposal_queries.ts'
import { forumDescription, forumName } from '../ui/forum_updates_fixtures.ts'
import { abstract, shareATalkIdeaWithOtherResearchers, title } from '../ui/walkthrough/share_a_talk_idea_with_other_researchers.ts'
import { forumCollection, readFromPds, talkCollection, test } from './pds_fixtures.ts'

test('Charlie opens Alice’s talk after the demo reloads it from the local PDS', async ({ page, pdsSite, request }, testInfo) => {
  const { pds } = pdsSite
  await shareATalkIdeaWithOtherResearchers(page, testInfo, async link => {
    const path = parseProposalPath(new URL(link).pathname)
    if (!path) throw new Error('Alice did not share a proposal link.')
    const forumResponse = await request.get('/api/forums', { params: { slug: path.forumSlug } })
    expect(forumResponse.ok()).toBe(true)
    const forum: ForumView = await forumResponse.json()
    expect(forum).toMatchObject({ name: forumName, createdBy: pds.accounts.alice })
    const proposalsResponse = await request.get(`/api/forums/${forum.id}/proposals`)
    expect(proposalsResponse.ok()).toBe(true)
    const proposals: ProposalSummary[] = await proposalsResponse.json()
    const [talk] = proposals
    expect(proposals).toHaveLength(1)
    expect(talk).toMatchObject({ slug: path.proposalSlug, author: pds.accounts.alice })

    const forumUri = `at://${pds.repoDid}/${forumCollection}/${forum.id}`
    const forumRecord = await readFromPds(pds, 'getRecord', { collection: forumCollection, rkey: forum.id })
    expect(forumRecord).toMatchObject({
      uri: forumUri,
      value: {
        $type: forumCollection, name: forumName, slug: path.forumSlug,
        description: forumDescription, createdBy: pds.accounts.alice,
      },
    })
    const talkRecord = await readFromPds(pds, 'getRecord', { collection: talkCollection, rkey: talk.id })
    expect(talkRecord).toMatchObject({
      uri: `at://${pds.repoDid}/${talkCollection}/${talk.id}`,
      value: {
        $type: talkCollection, slug: path.proposalSlug, forum: forumUri, title, abstract,
        author: pds.accounts.alice, publishedAt: talk.publishedAt,
      },
    })

    await pdsSite.restartApp()
  })
})
