import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createInMemoryForumRepository } from '../../src/adapters/in_memory_forum_repository.ts'
import { browseForums } from '../../src/use_cases/browse_forums/browse_forums.ts'
import { browseProposals } from '../../src/use_cases/browse_proposals/browse_proposals.ts'
import { createForum } from '../../src/use_cases/create_forum/create_forum.ts'
import { proposeTalk } from '../../src/use_cases/propose_talk/propose_talk.ts'
import { readProposal } from '../../src/use_cases/read_proposal/read_proposal.ts'

const alice = { did: 'did:plc:alice', handle: 'alice.example.org' }
const bob = { did: 'did:plc:bob', handle: 'bob.example.org' }
const founder = { did: 'did:plc:founder', handle: 'founder.example.org' }

test('Alice publishes a dated talk proposal that Charlie can read while signed out', async () => {
  const repository = createInMemoryForumRepository()
  const publishedAt = '2026-12-19T09:00:00.000Z'
  const abstract = `Replication work can take months. Who gets credit when a team checks a published result?

I’ll compare how journals and funders recognize replication work and suggest a way to credit the people who do it.`

  const birds = await createForum(repository, founder, { name: 'Urban Bird Ecology' })
  const seafloor = await createForum(repository, founder, { name: 'Mapping the Ocean Floor' })
  assert.ok(birds.ok && seafloor.ok)
  assert.deepEqual(await browseForums(repository), [seafloor.value, birds.value])

  const creation = await createForum(repository, alice, {
    name: 'Rethink Scientific Incentives',
    description: 'A place to discuss how incentives shape scientific research.',
  })
  assert.ok(creation.ok)
  const forum = creation.value
  assert.equal(forum.slug, 'rethink-scientific-incentives')
  assert.deepEqual(await browseForums(repository), [seafloor.value, forum, birds.value])

  const author = { ...alice }
  const publication = await proposeTalk(repository, author, forum.id, {
    title: 'Who gets credit for replication?',
    abstract,
  }, () => new Date(publishedAt))
  assert.ok(publication.ok)
  author.handle = 'alice-renamed.example.org'

  const reading = await readProposal(repository, forum.id, publication.value.id)
  assert.deepEqual(reading, {
    forum,
    proposal: {
      id: publication.value.id,
      forumId: forum.id,
      title: 'Who gets credit for replication?',
      slug: 'who-gets-credit-for-replication',
      abstract,
      format: 'talk',
      author: alice,
      publishedAt,
    },
  })
})

test('forum names are unique across creators after normalizing case, whitespace, and Unicode', async () => {
  const repository = createInMemoryForumRepository()
  assert.deepEqual(await browseForums(repository), [])

  const original = await createForum(repository, alice, { name: 'Café Research', description: 'Research discussions.' })
  assert.ok(original.ok)
  for (const name of ['  Café Research  ', 'CAFÉ RESEARCH', 'Café   Research', 'Cafe\u0301 Research']) {
    const duplicate = await createForum(repository, founder, { name, description: 'A different description.' })
    assert.ok(!duplicate.ok && duplicate.error === 'name_taken', `Expected a conflict for ${name}`)
    assert.deepEqual(duplicate.forum, original.value)
  }
  assert.deepEqual(await browseForums(repository), [original.value])

  for (const name of ['Cafe Research', 'Café-Research']) {
    assert.ok((await createForum(repository, founder, { name })).ok)
  }
  assert.deepEqual((await browseForums(repository)).map(forum => forum.name).sort(), ['Cafe Research', 'Café Research', 'Café-Research'])
})

test('forum name lookup and creation treat Greek sigma forms as case-insensitive matches', async () => {
  const repository = createInMemoryForumRepository()
  const original = await createForum(repository, alice, { name: 'ΚΟΣΜΟΣ' })
  assert.ok(original.ok)
  assert.deepEqual(await repository.findForumByName('κοσμοσ'), original.value)

  const duplicate = await createForum(repository, founder, { name: 'κοσμοσ' })
  assert.ok(!duplicate.ok && duplicate.error === 'name_taken')
  assert.deepEqual(duplicate.forum, original.value)
})

test('concurrent creations of the same normalized forum name keep one forum', async () => {
  const repository = createInMemoryForumRepository()
  const firstInput = { name: 'Open   Research', description: 'Alice’s forum.' }
  const secondInput = { name: 'OPEN RESEARCH', description: 'The other founder’s forum.' }
  const [first, second] = await Promise.all([
    createForum(repository, alice, firstInput),
    createForum(repository, founder, secondInput),
  ])

  const winner = first.ok ? first : second
  const conflict = first.ok ? second : first
  assert.ok(winner.ok)
  assert.ok(!conflict.ok && conflict.error === 'name_taken')
  assert.deepEqual(conflict.forum, winner.value)
  assert.deepEqual(winner.value.createdBy, first.ok ? alice : founder)
  assert.equal(winner.value.description, (first.ok ? firstInput : secondInput).description)
  assert.deepEqual(await browseForums(repository), [winner.value])
})

test('public slugs preserve Unicode and disambiguate punctuation, symbols, and reserved paths', async () => {
  const repository = createInMemoryForumRepository()
  for (const [name, slug] of [
    ['Research   Data', 'research-data'],
    ['Research-Data', 'research-data-2'],
    ['Sign in', 'sign-in-2'],
    ['Cafe\u0301 科学', 'café-科学'],
    ['!?', 'forum'],
    ['+$', 'forum-2'],
  ]) {
    const forum = await createForum(repository, alice, { name })
    assert.ok(forum.ok)
    assert.equal(forum.value.slug, slug)
  }

  const forum = await createForum(repository, alice, { name: 'Talk routes' })
  assert.ok(forum.ok)
  for (const [title, slug] of [
    ['Propose', 'propose-2'],
    ['E\u0301criture et 研究', 'écriture-et-研究'],
    ['?#', 'session'],
  ]) {
    const proposal = await proposeTalk(repository, alice, forum.value.id, { title, abstract: 'Research talks.' })
    assert.ok(proposal.ok)
    assert.equal(proposal.value.slug, slug)
  }
})

test('concurrent talks with the same title keep separate public slugs and authors', async () => {
  const repository = createInMemoryForumRepository()
  const forum = await createForum(repository, founder, { name: 'Research Credit' })
  assert.ok(forum.ok)
  const { id: forumId } = forum.value
  const title = 'Who gets credit?'
  const firstAbstract = 'Credit journal and data contributions.'
  const secondAbstract = 'Credit fieldwork and peer review.'
  const [first, second] = await Promise.all([
    proposeTalk(repository, alice, forumId, { title, abstract: firstAbstract }),
    proposeTalk(repository, bob, forumId, { title, abstract: secondAbstract }),
  ])
  assert.ok(first.ok && second.ok)
  assert.notEqual(first.value.id, second.value.id)
  assert.equal(first.value.slug, 'who-gets-credit')
  assert.equal(second.value.slug, 'who-gets-credit-2')
  assert.deepEqual((await readProposal(repository, forumId, first.value.id))?.proposal, first.value)
  assert.deepEqual((await readProposal(repository, forumId, second.value.id))?.proposal, second.value)
  assert.equal(first.value.abstract, firstAbstract)
  assert.equal(second.value.abstract, secondAbstract)
  assert.deepEqual(first.value.author, alice)
  assert.deepEqual(second.value.author, bob)
})

test('creating a forum and publishing require sign-in', async () => {
  const repository = createInMemoryForumRepository()
  const fields = { name: 'Research Forum' }

  const deniedForum = await createForum(repository, null, fields)
  assert.ok(!deniedForum.ok)
  assert.equal(deniedForum.error, 'sign_in_required')

  const forum = await createForum(repository, alice, fields)
  assert.ok(forum.ok)
  const deniedProposal = await proposeTalk(repository, null, forum.value.id, {
    title: 'Research methods', abstract: 'Compare methods.',
  })
  assert.ok(!deniedProposal.ok)
  assert.equal(deniedProposal.error, 'sign_in_required')
})

test('invalid fields are rejected and valid fields are trimmed', async () => {
  const repository = createInMemoryForumRepository()
  const name = 'F'.repeat(160)
  for (const fields of [{ name: '  ' }, { name: `${name}F` }, { name, description: 'D'.repeat(501) }]) {
    const result = await createForum(repository, alice, fields)
    assert.ok(!result.ok)
    assert.equal(result.error, 'invalid_input')
  }

  const forum = await createForum(repository, alice, { name: `  ${name}  `, description: '  ' })
  assert.ok(forum.ok)
  assert.equal(forum.value.name, name)
  assert.equal(Object.hasOwn(forum.value, 'description'), false)

  const title = 'T'.repeat(160)
  const abstract = 'A'.repeat(4_000)
  const fields = { title, abstract }
  for (const invalid of [
    { title: '  ' },
    { title: `${title}T` },
    { abstract: '  ' },
    { abstract: `${abstract}A` },
  ]) {
    const result = await proposeTalk(repository, alice, forum.value.id, { ...fields, ...invalid })
    assert.ok(!result.ok)
    assert.equal(result.error, 'invalid_input')
  }

  const proposal = await proposeTalk(repository, alice, forum.value.id, {
    title: `  ${title}  `, abstract: `  ${abstract}  `,
  })
  assert.ok(proposal.ok)
  assert.equal(proposal.value.title, title)
  assert.equal(proposal.value.abstract, abstract)
  assert.equal(proposal.value.format, 'talk')
})

test('Alice can publish in another person’s forum and read proposals by exact IDs', async () => {
  const repository = createInMemoryForumRepository()
  const [firstForum, secondForum] = await Promise.all([
    createForum(repository, founder, { name: 'Research Forum' }),
    createForum(repository, founder, { name: 'Research Methods Exchange' }),
  ])
  assert.ok(firstForum.ok)
  assert.ok(secondForum.ok)
  assert.notEqual(firstForum.value.id, secondForum.value.id)
  assert.deepEqual(await browseProposals(repository, firstForum.value.id), [])
  assert.equal(await browseProposals(repository, 'missing'), null)

  const proposalFields = { title: 'Research methods', abstract: 'Compare methods.' }
  const missingForum = await proposeTalk(repository, alice, 'missing', proposalFields)
  assert.ok(!missingForum.ok)
  assert.equal(missingForum.error, 'not_found')

  const newerTime = '2026-12-19T09:15:00.000Z'
  const olderTime = '2026-12-19T09:00:00.000Z'
  const firstProposal = await proposeTalk(repository, alice, firstForum.value.id, proposalFields, () => new Date(newerTime))
  const secondProposal = await proposeTalk(repository, alice, firstForum.value.id, {
    ...proposalFields,
    abstract: 'Discuss how to reproduce published results.',
  }, () => new Date(newerTime))
  const olderProposal = await proposeTalk(repository, alice, firstForum.value.id, proposalFields, () => new Date(olderTime))
  const otherForumProposal = await proposeTalk(repository, alice, secondForum.value.id, proposalFields)
  assert.ok(firstProposal.ok && secondProposal.ok && olderProposal.ok && otherForumProposal.ok)
  assert.notEqual(firstProposal.value.id, secondProposal.value.id)
  assert.equal(otherForumProposal.value.slug, firstProposal.value.slug)

  assert.deepEqual(await browseProposals(repository, firstForum.value.id), [
    { id: secondProposal.value.id, slug: 'research-methods-2', title: 'Research methods', format: 'talk', author: alice, publishedAt: newerTime },
    { id: firstProposal.value.id, slug: 'research-methods', title: 'Research methods', format: 'talk', author: alice, publishedAt: newerTime },
    { id: olderProposal.value.id, slug: 'research-methods-3', title: 'Research methods', format: 'talk', author: alice, publishedAt: olderTime },
  ])

  const firstReading = await readProposal(repository, firstForum.value.id, firstProposal.value.id)
  const secondReading = await readProposal(repository, firstForum.value.id, secondProposal.value.id)
  assert.equal(firstReading?.proposal.abstract, 'Compare methods.')
  assert.equal(secondReading?.proposal.abstract, 'Discuss how to reproduce published results.')
  assert.equal(await readProposal(repository, secondForum.value.id, firstProposal.value.id), null)
  assert.equal(await readProposal(repository, firstForum.value.id, 'missing'), null)
})
