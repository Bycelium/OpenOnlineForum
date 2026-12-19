import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createInMemoryForumRepository } from '../../src/adapters/in_memory_forum_repository.ts'
import { createForum } from '../../src/use_cases/create_forum/create_forum.ts'
import { proposeSession } from '../../src/use_cases/propose_session/propose_session.ts'
import { readProposal } from '../../src/use_cases/read_proposal/read_proposal.ts'

const alice = { did: 'did:plc:alice', handle: 'alice.example.org' }

test('Alice publishes a proposal that Bob can read while signed out', async () => {
  const repository = createInMemoryForumRepository()

  const creation = await createForum(repository, alice, {
    name: 'Forum for Aligned Scientific Incentives',
    description: 'A place to discuss how incentives shape scientific research.',
  })
  assert.ok(creation.ok)
  const forum = creation.value

  const publication = await proposeSession(repository, alice, forum.id, {
    title: 'Who gets credit for replication?',
    abstract: 'We will compare how journals and funders recognize replication work.',
    format: 'workshop',
    speakerCredits: 'Alice Nguyen and Mina Jones',
  })
  assert.ok(publication.ok)

  const reading = await readProposal(repository, forum.id, publication.value.id)
  assert.ok(reading)
  assert.equal(reading.forum.name, 'Forum for Aligned Scientific Incentives')
  assert.equal(reading.proposal.title, 'Who gets credit for replication?')
  assert.equal(reading.proposal.abstract, 'We will compare how journals and funders recognize replication work.')
  assert.equal(reading.proposal.format, 'workshop')
  assert.equal(reading.proposal.speakerCredits, 'Alice Nguyen and Mina Jones')
  assert.deepEqual(reading.proposal.author, alice)
})

test('creating a forum and publishing require sign-in', async () => {
  const repository = createInMemoryForumRepository()
  const fields = { name: 'Research Forum' }

  const deniedForum = await createForum(repository, null, fields)
  assert.ok(!deniedForum.ok)
  assert.equal(deniedForum.error, 'sign_in_required')

  const forum = await createForum(repository, alice, fields)
  assert.ok(forum.ok)
  const deniedProposal = await proposeSession(repository, null, forum.value.id, {
    title: 'Research methods', abstract: 'Compare methods.', format: 'talk',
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
  const fields = { title, abstract, format: 'poster' }
  for (const invalid of [
    { title: '  ' },
    { title: `${title}T` },
    { abstract: '  ' },
    { abstract: `${abstract}A` },
    { format: 'keynote' },
    { speakerCredits: 'Alice\nMina' },
  ]) {
    const result = await proposeSession(repository, alice, forum.value.id, { ...fields, ...invalid })
    assert.ok(!result.ok)
    assert.equal(result.error, 'invalid_input')
  }

  const proposal = await proposeSession(repository, alice, forum.value.id, {
    title: `  ${title}  `, abstract: `  ${abstract}  `, format: ' poster ', speakerCredits: '  ',
  })
  assert.ok(proposal.ok)
  assert.equal(proposal.value.title, title)
  assert.equal(proposal.value.abstract, abstract)
  assert.equal(proposal.value.format, 'poster')
  assert.equal(Object.hasOwn(proposal.value, 'speakerCredits'), false)
})

test('proposal reads match exact IDs within their forum', async () => {
  const repository = createInMemoryForumRepository()
  const fields = { name: 'Research Forum' }
  const founder = { did: 'did:plc:founder', handle: 'founder.example.org' }
  const [firstForum, secondForum] = await Promise.all([
    createForum(repository, founder, fields),
    createForum(repository, founder, fields),
  ])
  assert.ok(firstForum.ok)
  assert.ok(secondForum.ok)
  assert.notEqual(firstForum.value.id, secondForum.value.id)

  const proposalFields = { title: 'Research methods', abstract: 'Compare methods.', format: 'talk' }
  const missingForum = await proposeSession(repository, alice, 'missing', proposalFields)
  assert.ok(!missingForum.ok)
  assert.equal(missingForum.error, 'not_found')

  const firstProposal = await proposeSession(repository, alice, firstForum.value.id, proposalFields)
  const secondProposal = await proposeSession(repository, alice, firstForum.value.id, {
    ...proposalFields,
    abstract: 'Discuss how to reproduce published results.',
  })
  assert.ok(firstProposal.ok)
  assert.ok(secondProposal.ok)
  assert.notEqual(firstProposal.value.id, secondProposal.value.id)

  const firstReading = await readProposal(repository, firstForum.value.id, firstProposal.value.id)
  const secondReading = await readProposal(repository, firstForum.value.id, secondProposal.value.id)
  assert.equal(firstReading?.proposal.abstract, 'Compare methods.')
  assert.equal(secondReading?.proposal.abstract, 'Discuss how to reproduce published results.')
  assert.equal(await readProposal(repository, secondForum.value.id, firstProposal.value.id), null)
  assert.equal(await readProposal(repository, firstForum.value.id, 'missing'), null)
})
