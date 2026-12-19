import type { Identity } from '../src/domain/identity.ts'
import type { ForumNewsletter } from '../src/ports/forum_newsletter.ts'
import type { ForumRepository } from '../src/ports/forum_repository.ts'
import { createForum } from '../src/use_cases/create_forum/create_forum.ts'
import { proposeTalk } from '../src/use_cases/propose_talk/propose_talk.ts'
import { demoAccounts } from './demo_accounts.ts'

const [alice, bob] = demoAccounts
const seedNewsletter: Pick<ForumNewsletter, 'publishProposal'> = {
  async publishProposal() {},
}
const demoFounder: Identity = { did: 'did:plc:demo-founder', handle: 'demo-founder.example.org' }
const demoForums = [
  {
    name: 'Mapping the Ocean Floor',
    description: 'How researchers chart the seafloor and share bathymetric data.',
    talks: [
      {
        author: alice.identity,
        date: '2026-12-02T09:00:00Z',
        title: 'What a sonar pass can miss',
        abstract: 'I’ll show how narrow gaps between survey lines can hide small features on the seafloor and how survey teams decide where to make another pass.',
      },
      {
        author: bob.identity,
        date: '2026-12-08T09:00:00Z',
        title: 'A shared bathymetry map for a changing shoreline',
        abstract: 'Coastal surveys often cover the same places with different equipment and at different tides. I’ll use a harbor to show how we combine survey records and mark the parts of the map where depth is uncertain.',
      },
      {
        author: alice.identity,
        date: '2026-12-13T09:00:00Z',
        title: 'Comparing multibeam surveys when two ships map the same stretch of seafloor',
        abstract: 'Two ships can produce different depth estimates over the same track. I’ll walk through a pair of surveys and show how we check whether the difference comes from the water, the instruments, or the terrain.\n\nI’ll also show what we share alongside the final map so other researchers can repeat those checks.',
      },
    ],
  },
  {
    name: 'Urban Bird Ecology',
    description: 'How birds adapt to life in cities.',
    talks: [],
  },
]

export async function seedDemoForums(repository: ForumRepository) {
  await Promise.all(demoForums.map(async ({ name, description, talks }) => {
    const forum = await createForum(repository, demoFounder, { name, description })
    if (!forum.ok) throw new Error(forum.message)

    await Promise.all(talks.map(async ({ author, date, title, abstract }) => {
      const proposal = await proposeTalk(repository, seedNewsletter, author, forum.value.id, { title, abstract }, () => new Date(date))
      if (!proposal.ok) throw new Error(proposal.message)
    }))
  }))
}
