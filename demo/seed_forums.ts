import type { ForumNewsletter } from '../src/ports/forum_newsletter.ts'
import type { ForumRepository } from '../src/ports/repositories/forum_repository.ts'
import type { SessionRepository } from '../src/ports/repositories/session_repository.ts'
import { createForum } from '../src/use_cases/create_forum/create_forum.ts'
import { publishTalk } from '../src/use_cases/publish_talk/publish_talk.ts'
import type { DemoAccounts } from './demo_accounts.ts'

const seedNewsletter: Pick<ForumNewsletter, 'publishSession'> = {
  async publishSession() {},
}
const demoForums = [
  {
    name: 'Mapping the Ocean Floor',
    description: 'How researchers chart the seafloor and share bathymetric data.',
    talks: [
      {
        author: 'alice',
        date: '2026-12-02T09:00:00Z',
        title: 'What a sonar pass can miss',
        estimatedDurationMinutes: 5,
        presentationLanguage: 'English',
        abstract: 'I’ll show how narrow gaps between survey lines can hide small features on the seafloor and how survey teams decide where to make another pass.',
      },
      {
        author: 'bob',
        date: '2026-12-08T09:00:00Z',
        title: 'A shared bathymetry map for a changing shoreline',
        estimatedDurationMinutes: 15,
        presentationLanguage: 'English and French',
        abstract: 'Coastal surveys often cover the same places with different equipment and at different tides. I’ll use a harbor to show how we combine survey records and mark the parts of the map where depth is uncertain.',
      },
      {
        author: 'alice',
        date: '2026-12-13T09:00:00Z',
        title: 'Comparing multibeam surveys when two ships map the same stretch of seafloor',
        estimatedDurationMinutes: 25,
        presentationLanguage: 'English',
        abstract: 'Two ships can produce different depth estimates over the same track. I’ll walk through a pair of surveys and show how we check whether the difference comes from the water, the instruments, or the terrain.\n\nI’ll also show what we share alongside the final map so other researchers can repeat those checks.',
      },
    ],
  },
  {
    name: 'Urban Bird Ecology',
    description: 'How birds adapt to life in cities.',
    talks: [],
  },
] as const

export async function seedDemoForums(forums: ForumRepository, sessions: SessionRepository, accounts: DemoAccounts) {
  await Promise.all(demoForums.map(async ({ name, description, talks }) => {
    const forum = await createForum(forums, accounts.founder, { name, description })
    if (!forum.ok) throw new Error(forum.message)

    await Promise.all(talks.map(async ({ author, date, ...input }) => {
      const publication = await publishTalk(
        { forums, sessions }, seedNewsletter, accounts[author], forum.value.id, input, () => new Date(date),
      )
      if (!publication.ok) throw new Error(publication.message)
    }))
  }))
}
