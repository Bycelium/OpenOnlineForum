import test from 'node:test'
import assert from 'node:assert/strict'
import { applyForumCommand } from './apply_forum_command.ts'
import { availabilityForInterval, slotAvailability } from '../share_availability/calendar.ts'
import { waitingProposals } from './project_sessions.ts'
import type { AvailabilityStatus } from '../share_availability/model.ts'
import type { Command, ForumData } from './data.ts'
import type { ForumRepository, IdentityProvider } from './forum_repository.ts'
import { bindForumRepository, createMemoryForumRepository } from './local_forum_repository.ts'
import type { Interval } from '../time.ts'
import { BrowserForumSnapshotStore, BrowserIdentityProvider, createBrowserForumRepository } from './store_forum.ts'
import { seed as demoSeed } from '../../demo/seed_demo.ts'
import { firstRound, fixtureNow, forumData, gathering, range } from '../../tests/fixtures/forum.ts'

class TestStorage implements Storage {
  private entries = new Map<string, string>()
  get length() { return this.entries.size }
  key(index: number) { return [...this.entries.keys()][index] ?? null }
  clear() { this.entries.clear() }
  getItem(key: string) { return this.entries.get(key) ?? null }
  setItem(key: string, value: string) { this.entries.set(key, value) }
  removeItem(key: string) { this.entries.delete(key) }
}

const seed = (): ForumData => ({
  profiles: [{ id: 'a', name: 'Amy', handle: 'amy.test' }],
  availability: [],
  forums: [{ id: 'e-forum', title: 'Local gathering', description: '', editionIds: ['e'], sessions: [] }],
  events: [{
    id: 'e', phase: 'gathering', organizerIds: ['a'],
    sessionIds: [], sessions: [], rooms: [], published: { slots: [], blocks: [] },
    draft: { slots: [], blocks: [] }, bookings: [], meetingUrl: '',
  }],
})
const bookingTime = Date.parse('2027-09-01T00:00Z')
const key = 'open-online-forum.conferences.v2'
const add = (id: string) => (data: ForumData): ForumData => ({
  ...data, profiles: [...data.profiles, { id, name: id, handle: id + '.test' }],
})

function storedShape(data: ForumData) {
  return { ...data, events: data.events.map(({ sessions, ...edition }) => edition) }
}

function repositoryFixture(kind: 'memory' | 'browser') {
  const initial = forumData(gathering())
  const now = () => fixtureNow
  let identity: IdentityProvider
  let repository: ForumRepository
  if (kind === 'memory') {
    let actorId: string | null = 'amy'
    identity = { current: () => actorId, select: id => { actorId = id } }
    repository = createMemoryForumRepository(initial, identity, now)
  } else {
    const storage = new TestStorage()
    identity = new BrowserIdentityProvider(storage, 'amy')
    repository = createBrowserForumRepository(storage, new BrowserForumSnapshotStore(storage, initial), identity, now)
  }
  return { identity, repository }
}

for (const kind of ['memory', 'browser'] as const) {
  test(`${kind} forum adapter creates a permanent forum and an independent edition`, async () => {
    const { identity, repository } = repositoryFixture(kind)
    const initial = await repository.load()
    const creation = { type: 'create-forum', id: ' maps ', title: ' Open Maps ', description: ' ' } as const
    identity.select(null)
    await assert.rejects(repository.execute({ actorId: null, editionId: null, command: creation }), /Sign in/)
    identity.select('unknown')
    await assert.rejects(repository.execute({ actorId: 'unknown', editionId: null, command: creation }), /Sign in/)
    identity.select('amy')
    const run = (command: Command, editionId: string | null = null) => repository.execute({ actorId: 'amy', editionId, command })
    await assert.rejects(run({ ...creation, id: ' ' }), /forum ID/)
    await assert.rejects(run({ ...creation, title: ' ' }), /forum name/)

    const created = await run(creation)
    assert.deepEqual(created.data.forums.at(-1), { id: 'maps', title: 'Open Maps', description: '', editionIds: [], sessions: [] })
    assert.deepEqual(created.data.events, initial.events)
    await assert.rejects(run({ ...creation, id: 'maps' }), /already exists/)
    await run({ type: 'create-edition', forumId: 'maps', id: 'map-edition' })
    const planningStart = '2026-11-14T14:45:00.000Z'
    await run({ type: 'begin-planning', planningStart }, 'map-edition')
    const saved = await repository.load()
    assert.deepEqual(saved.forums[0], initial.forums[0])
    assert.deepEqual(saved.events[0], initial.events[0])
    assert.deepEqual(saved.forums.at(-1)?.editionIds, ['map-edition'])
    assert.equal(saved.events.at(-1)?.planningStart, planningStart)
    assert.deepEqual(saved.events.at(-1)?.organizerIds, ['amy'])
  })

  test(`${kind} forum adapter commits commands against the latest snapshot and keeps rejected writes atomic`, async () => {
    const { identity, repository } = repositoryFixture(kind)
    const execute = (command: Command, editionId: string | null = null) => repository.execute({ actorId: 'amy', editionId, command })
    const initial = await repository.load()
    const forumId = initial.forums[0].id
    let notifications = 0
    const unsubscribe = repository.subscribe(() => { notifications += 1 })

    const prepare = async (id: string) => {
      await execute({ type: 'create-edition', forumId, id })
      const planningStart = '2026-11-14T14:45:00.000Z'
      const { data } = await execute({ type: 'begin-planning', planningStart }, id)
      const [room] = data.events.find(event => event.id === id)!.rooms
      const reloaded = (await repository.load()).events.find(event => event.id === id)!
      assert.equal(reloaded.planningStart, planningStart)
      assert.equal('title' in reloaded, false)
      assert.equal('description' in reloaded, false)
      const round = firstRound()
      round.slots = [{ ...round.slots[0], roomId: room.id }]
      await execute({ type: 'draft', round }, id)
      return round
    }
    const first = await prepare('spring')
    const second = await prepare('autumn')
    const publish = { type: 'publish', meetingUrl: 'https://example.org/venue' } as const
    await assert.rejects(execute({ ...publish, expected: { slots: [], blocks: [] } }, 'spring'), /draft changed/)
    const proposals = await execute({ type: 'forum-submit', forumId, title: 'Field notes', description: 'A second proposal', format: 'talk', speakerCredits: '' })
    const proposalIds = ['a', proposals.data.forums[0].sessions.at(-1)!.id]

    const attempts = await Promise.allSettled([
      execute({ ...publish, expected: first }, 'spring'),
      execute({ ...publish, expected: second }, 'autumn'),
    ])
    assert.equal(attempts.filter(attempt => attempt.status === 'fulfilled').length, 1)
    const rejected = attempts.find(attempt => attempt.status === 'rejected')!
    assert.match(String(rejected.reason), /already confirmed or live/)
    const published = (await repository.load()).events.find(event => event.phase === 'booking')!
    assert.equal(published.comments, undefined)
    assert.equal(published.meetingUrl, publish.meetingUrl)
    assert.equal((await repository.load()).events.filter(event => event.phase === 'planning').length, 1)

    const claims = await Promise.allSettled(proposalIds.map(sessionId =>
      execute({ type: 'book', sessionId, slotId: 'first', unplannedOnly: true }, published.id)))
    assert.equal(claims.filter(attempt => attempt.status === 'fulfilled').length, 1)
    assert.match(String(claims.find(attempt => attempt.status === 'rejected')!.reason), /slot is full/)
    const winner = proposalIds[claims.findIndex(attempt => attempt.status === 'fulfilled')]
    const comments = await execute({ type: 'edition-comment', text: 'I’ll attend.' }, published.id)
    const saved = comments.data.events.find(event => event.id === published.id)!
    assert.deepEqual(saved.bookings, [{ sessionId: winner, slotId: 'first' }])
    assert.ok(saved.comments?.[0].id)
    assert.deepEqual(saved.comments, (await repository.load()).events.find(event => event.id === published.id)?.comments)

    const spot = range('15:00', '15:15')
    const availability = await execute({ type: 'edit-availability', status: 'available', ranges: [spot] })
    assert.equal(slotAvailability(availability.data.availability, 'amy', spot), 'available')
    const undone = await execute({ type: 'restore-availability', changes: availability.undo })
    assert.equal(slotAvailability(undone.data.availability, 'amy', spot), 'unknown')

    await assert.rejects(repository.execute({
      actorId: 'amy', editionId: published.id, command: { type: 'release', sessionId: winner },
      booking: { actorId: 'amy', sessionId: winner, slotId: null },
    }), /booking changed/)
    const before = await repository.load()
    identity.select('ben')
    await assert.rejects(execute({ type: 'edition-comment', text: 'Stale profile' }, published.id), /profile changed/)
    assert.deepEqual(await repository.load(), before)
    assert.equal(notifications, 0)
    unsubscribe()
    const result = await repository.execute({ actorId: 'ben', editionId: published.id, command: { type: 'edition-comment', text: 'Second comment' } })
    assert.equal(result.data.events.find(event => event.id === published.id)?.comments?.length, 2)
    assert.equal(notifications, 0)
  })
}

test('a queued write verifies the profile when the transaction begins', async () => {
  const data = forumData(gathering())
  let actor: string | null = 'amy'
  const identity: IdentityProvider = { current: () => actor, select: id => { actor = id } }
  const gate = Promise.withResolvers<void>()
  const repository = bindForumRepository({
    read: () => data,
    async update(change) {
      await gate.promise
      return change(data)
    },
  }, identity, () => fixtureNow)
  const pending = repository.execute({
    actorId: 'amy', editionId: null,
    command: { type: 'create-edition', forumId: data.forums[0].id, id: 'later' },
  })
  identity.select('ben')
  gate.resolve()
  await assert.rejects(pending, /profile changed/)
  assert.equal(data.events.length, 1)
})

test('browser repositories read latest changes and concurrently preserve updates', async () => {
  const storage = new TestStorage()
  const initial = seed()
  const one = new BrowserForumSnapshotStore(storage, initial)
  const two = new BrowserForumSnapshotStore(storage, seed())
  initial.profiles.pop()
  one.read().profiles[0].name = 'changed outside the repository'
  assert.equal(one.read().profiles[0].name, 'Amy')
  await Promise.all([one.update(add('b')), two.update(add('c'))])
  assert.deepEqual(one.read().profiles.map(p => p.id).sort(), ['a', 'b', 'c'])
  assert.deepEqual(two.read(), one.read())
  await assert.rejects(one.update(() => { throw new Error('booking rejected') }), /rejected/)
  assert.equal(two.read().profiles.length, 3)
})

test('existing and new draft items keep their instants through a browser round trip', async () => {
  const storage = new TestStorage()
  const repo = new BrowserForumSnapshotStore(storage, seed())
  const block = { id: 'plenary', kind: 'plenary' as const, title: 'Plenary',
    start: '2027-01-14T07:15:00-05:00', end: '2027-01-14T07:30:00-05:00' }
  const now = Date.parse('2027-01-01T00:00:00Z')
  await repo.update(data => applyForumCommand(data, 'e', 'a', { type: 'begin-planning' }, now))
  await repo.update(data => applyForumCommand(data, 'e', 'a', {
    type: 'draft', round: { blocks: [block], slots: [] },
  }, now))
  assert.deepEqual(repo.read().events[0].draft.blocks, [block])

  const earlier = { ...block, id: 'earlier', start: '2027-01-13T11:45:00Z', end: '2027-01-13T12:00:00Z' }
  await repo.update(data => applyForumCommand(data, 'e', 'a', {
    type: 'draft', round: { blocks: [earlier, block], slots: [] },
  }, now))
  const saved = new BrowserForumSnapshotStore(storage, seed()).read().events[0]
  assert.deepEqual(saved.draft.blocks, [earlier, block])
})

test('concurrent browser updates persist one canonical proposal and independent edition memberships', async () => {
  const storage = new TestStorage()
  const first = new BrowserForumSnapshotStore(storage, demoSeed)
  const second = new BrowserForumSnapshotStore(storage, demoSeed)
  const forumId = 'assembly-forum'
  const editionId = 'later'
  const sessionId = 'public-research'
  await first.update(data => applyForumCommand(data, null, 'asha', { type: 'create-edition', forumId, id: editionId }))
  const assembly = first.read().events.find(event => event.id === 'assembly')!
  await first.update(data => ({ ...data, events: data.events.map(event => event.id === editionId ? {
    ...event, phase: 'booking', rooms: assembly.rooms, published: assembly.published,
  } : event) }))
  const claim = (data: ForumData) => applyForumCommand(data, editionId, 'mira', {
    type: 'book', sessionId, slotId: 'talk-later',
  }, bookingTime)
  await assert.rejects(first.update(claim), /another edition|already booked|already has a slot/)
  const stale = second.read()
  await first.update(data => applyForumCommand(data, assembly.id, 'mira', { type: 'release', sessionId }, bookingTime))
  await Promise.all([
    first.update(claim),
    second.update(data => applyForumCommand(data, null, 'rafael', { type: 'forum-comment', forumId, sessionId, text: 'A shared comment' })),
  ])
  const saved = new BrowserForumSnapshotStore(storage, demoSeed).read()
  assert.equal(stale.events.find(event => event.id === editionId)?.sessions.length, 0)
  assert.equal(saved.events.find(event => event.id === editionId)?.sessions[0].comments.at(-1)?.text, 'A shared comment')
  assert.deepEqual(saved.events.find(event => event.id === assembly.id)?.bookings, assembly.bookings.filter(booking => booking.sessionId !== sessionId))
  assert.deepEqual(saved.events.find(event => event.id === editionId)?.bookings, [{ sessionId, slotId: 'talk-later' }])
  assert.deepEqual(saved.events.find(event => event.id === 'january')?.sessionIds, [])
  const raw = JSON.parse(storage.getItem(key)!)
  assert.ok(raw.events.every((event: Record<string, unknown>) => !('sessions' in event)))
  assert.equal(raw.forums.find((forum: { id: string }) => forum.id === forumId).sessions.filter((proposal: { id: string }) => proposal.id === sessionId).length, 1)

  const released = await second.update(data => applyForumCommand(data, editionId, 'mira', { type: 'release', sessionId }, bookingTime))
  assert.deepEqual(released.events.find(event => event.id === editionId)?.sessionIds, [])
  const forum = released.forums.find(forum => forum.id === forumId)!
  assert.equal(waitingProposals(forum, released.events, bookingTime).some(proposal => proposal.id === sessionId), true)
})

test('a stale browser tab cannot overwrite an owner’s panel announcement', async () => {
  const storage = new TestStorage()
  const forumId = 'aligned-incentives'
  const sessionId = 'review-labor'
  const repo = new BrowserForumSnapshotStore(storage, demoSeed)
  const second = new BrowserForumSnapshotStore(storage, demoSeed)
  await repo.update(data => data)
  const panel = (data: ForumData) => data.forums.find(forum => forum.id === forumId)!.sessions.find(session => session.id === sessionId)!
  assert.equal(panel(repo.read()).panelSpeakers, 'undecided')
  assert.equal(panel(second.read()).speakerCredits, '')
  const named = repo.read().events.find(event => event.id === 'assembly')!.sessions.find(session => session.format === 'panel')!
  assert.equal(named.panelSpeakers, undefined)
  assert.ok(named.speakerCredits.length > 0)

  const raw = storage.getItem(key)!
  const malformed = JSON.parse(raw) as ForumData
  panel(malformed).speakerCredits = 'Lea'
  storage.setItem(key, JSON.stringify(malformed))
  assert.throws(() => repo.read(), /unreadable structure/)
  storage.setItem(key, raw)

  const announce = (speakerCredits: string) => (data: ForumData) =>
    applyForumCommand(data, null, 'mira', { type: 'forum-confirm-panel-speakers', forumId, sessionId, speakerCredits })
  await repo.update(announce('  lea and the Methods Collective  '))
  await assert.rejects(second.update(announce('An older draft of the names')), /awaiting a speaker announcement/)
  const published = panel(new BrowserForumSnapshotStore(storage, demoSeed).read())
  assert.equal(published.panelSpeakers, undefined)
  assert.equal(published.speakerCredits, 'lea and the Methods Collective')
})

test('competing claims only persist the winner and clear their proposal-specific slot request', async () => {
  const storage = new TestStorage()
  const first = new BrowserForumSnapshotStore(storage, demoSeed)
  const second = new BrowserForumSnapshotStore(storage, demoSeed)
  const editionId = 'assembly'
  const edition = (data: ForumData) => data.events.find(event => event.id === editionId)!
  const proposals = [
    { personId: 'mira', sessionId: 'replication-credit' },
    { personId: 'jules', sessionId: 'citations' },
  ]
  await first.update(data => applyForumCommand(data, editionId, 'jules', { type: 'release', sessionId: 'citations' }, bookingTime))
  for (const { personId, sessionId } of proposals) {
    await first.update(data => applyForumCommand(data, editionId, personId, { type: 'request-slots', choice: 'time', sessionId }, bookingTime))
  }
  const candidates = [first, second]
  const claim = (personId: string, sessionId: string, slotId: string) => (data: ForumData) =>
    applyForumCommand(data, editionId, personId, { type: 'book', sessionId, slotId, unplannedOnly: true }, bookingTime)
  const results = await Promise.allSettled(proposals.map(({ personId, sessionId }, index) =>
    candidates[index].update(claim(personId, sessionId, 'talk-later'))))
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 1)
  const rejection = results.find(result => result.status === 'rejected')!
  assert.match(String(rejection.reason), /slot is full/)
  const winner = proposals[results.findIndex(result => result.status === 'fulfilled')]
  const loser = proposals[results.findIndex(result => result.status === 'rejected')]
  const reopened = new BrowserForumSnapshotStore(storage, demoSeed)
  const saved = edition(reopened.read())
  assert.deepEqual(saved.bookings.filter(booking => booking.slotId === 'talk-later'), [{ sessionId: winner.sessionId, slotId: 'talk-later' }])
  assert.ok(saved.sessionIds.includes(winner.sessionId))
  assert.ok(!saved.sessionIds.includes(loser.sessionId))
  assert.deepEqual(saved.slotRequests, [{ ...loser, choice: 'time' }])
  await assert.rejects(second.update(claim(winner.personId, winner.sessionId, 'talk-second-day-parallel')), /already has a slot/)
  assert.deepEqual(edition(reopened.read()), saved)
})

test('browser repositories persist swap signals and reject stale or malformed updates', async () => {
  const storage = new TestStorage()
  const first = new BrowserForumSnapshotStore(storage, demoSeed)
  const second = new BrowserForumSnapshotStore(storage, demoSeed)
  const edition = (data: ForumData) => data.events.find(event => event.id === 'assembly')!
  const sessionId = 'public-research'
  const slotId = 'talk-first'
  const booking = (data: ForumData) => edition(data).bookings.find(item => item.sessionId === sessionId)!
  const signal = (data: ForumData) => applyForumCommand(data, 'assembly', 'mira', { type: 'set-swap', sessionId, slotId, open: true }, bookingTime)
  assert.equal(booking(first.read()).openToSwap, undefined)
  await first.update(signal)
  assert.equal(booking(second.read()).openToSwap, true)
  assert.equal(edition(second.read()).bookings.find(item => item.sessionId === 'citations')?.openToSwap, true)

  const raw = storage.getItem(key)!
  const malformed = JSON.parse(raw) as ReturnType<typeof storedShape>
  const storedBooking = malformed.events.find(event => event.id === 'assembly')!.bookings.find(item => item.sessionId === sessionId)!
  Reflect.set(storedBooking, 'openToSwap', 'yes')
  storage.setItem(key, JSON.stringify(malformed))
  assert.throws(() => second.read(), /unreadable structure/)
  storage.setItem(key, raw)

  await second.update(data => applyForumCommand(data, 'assembly', 'mira', { type: 'book', sessionId, slotId: 'talk-later' }, bookingTime))
  await assert.rejects(first.update(signal), /booking changed/)
  assert.deepEqual(booking(first.read()), { sessionId, slotId: 'talk-later' })
})

test('ended bookings and reruns persist with canonical links and unchanged programme instants', async () => {
  const storage = new TestStorage()
  const repo = new BrowserForumSnapshotStore(storage, demoSeed)
  const original = repo.read()
  const forumId = 'assembly-forum'
  const editionId = 'assembly'
  const missedId = 'citations'
  const deliveredId = 'public-research'
  const missedSlot = 'talk-second-day'
  const afterProgramme = Date.parse('2027-09-21T00:00Z')
  await repo.update(data => applyForumCommand(data, null, 'jules', {
    type: 'mark-missed', forumId, editionId, sessionId: missedId, slotId: missedSlot,
  }, afterProgramme))
  await repo.update(data => applyForumCommand(data, null, 'mira', {
    type: 'offer-rerun', forumId, sessionId: deliveredId, format: 'talk', speakerCredits: 'Noor',
    title: 'Peer review after publication, revisited', description: 'A second discussion for new participants.',
  }, afterProgramme))

  const reopened = new BrowserForumSnapshotStore(storage, demoSeed)
  const saved = reopened.read()
  const oldEdition = original.events.find(event => event.id === editionId)!
  const edition = saved.events.find(event => event.id === editionId)!
  const forum = saved.forums.find(item => item.id === forumId)!
  const rerun = forum.sessions.find(session => session.rerunOf === deliveredId)!
  assert.deepEqual(edition.published, oldEdition.published)
  assert.deepEqual(edition.bookings.find(booking => booking.sessionId === missedId), { sessionId: missedId, slotId: missedSlot, missed: true })
  assert.deepEqual(edition.sessionIds, oldEdition.sessionIds)
  assert.deepEqual(forum.sessions.find(session => session.id === deliveredId), oldEdition.sessions.find(session => session.id === deliveredId))
  assert.equal(rerun.ownerId, 'mira')
  assert.deepEqual([rerun.interested, rerun.comments], [['mira'], []])
  const waiting = waitingProposals(forum, saved.events, afterProgramme).map(session => session.id)
  assert.ok(waiting.includes(missedId))
  assert.ok(waiting.includes(rerun.id))
  assert.ok(!waiting.includes(deliveredId))

  const raw = storage.getItem(key)!
  const invalidMissed = JSON.parse(raw) as ReturnType<typeof storedShape>
  const storedBooking = invalidMissed.events.find(event => event.id === editionId)!.bookings.find(item => item.sessionId === missedId)!
  Reflect.set(storedBooking, 'missed', false)
  storage.setItem(key, JSON.stringify(invalidMissed))
  assert.throws(() => reopened.read(), /unreadable structure/)

  for (const originalId of ['missing', rerun.id, missedId]) {
    const invalidRerun = JSON.parse(raw) as ReturnType<typeof storedShape>
    const storedRerun = invalidRerun.forums.find(item => item.id === forumId)!.sessions.find(session => session.id === rerun.id)!
    storedRerun.rerunOf = originalId
    storage.setItem(key, JSON.stringify(invalidRerun))
    assert.throws(() => reopened.read(), /unreadable structure/)
  }
  storage.setItem(key, raw)
  assert.deepEqual(reopened.read(), saved)
})

test('browser repositories merge concurrent calendar edits across conferences and profiles', async () => {
  const storage = new TestStorage()
  const initial = add('b')(seed())
  initial.events.push({ ...initial.events[0], id: 'other', organizerIds: [] })
  initial.forums.push({ id: 'other-forum', title: 'Other gathering', description: '', editionIds: ['other'], sessions: [] })
  const one = new BrowserForumSnapshotStore(storage, initial)
  const two = new BrowserForumSnapshotStore(storage, initial)
  const first = { start: '2027-01-01T13:00:00.000Z', end: '2027-01-01T13:15:00.000Z' }
  const later = { start: '2027-01-08T13:00:00.000Z', end: '2027-01-08T13:15:00.000Z' }
  const edit = (eventId: string | null, actorId: string, status: AvailabilityStatus, range: Interval) => (data: ForumData) =>
    applyForumCommand(data, eventId, actorId, { type: 'edit-availability', status, ranges: [range] })

  await Promise.all([
    one.update(edit('e', 'a', 'available', first)),
    two.update(edit('other', 'a', 'available', later)),
    two.update(edit(null, 'b', 'maybe', first)),
  ])

  const saved = one.read()
  assert.deepEqual(saved, two.read())
  assert.deepEqual(saved.availability, [
    { personId: 'a', ranges: [first, later], answered: [first, later] },
    { personId: 'b', ranges: [], answered: [first], tentative: [first] },
  ])
  assert.deepEqual(saved.events, initial.events)
  assert.deepEqual(availabilityForInterval(saved.availability, first, ['a', 'b']), {
    full: 1, partial: 0, maybe: 1, unavailable: 0, unknown: 0,
  })
})

test('unreadable saves raise errors and are preserved when an update fails', async () => {
  const storage = new TestStorage()
  const repo = new BrowserForumSnapshotStore(storage, seed())
  const invalidAvailability = seed()
  invalidAvailability.availability.push({ personId: 'a', ranges: [], answered: [],
    tentative: [{ start: 'no instant', end: '2027-09-16T13:00:00Z' }] })
  const invalidMembership = storedShape(forumData(gathering()))
  invalidMembership.events[0].sessionIds.push(invalidMembership.forums[0].sessions[0].id)
  const invalidCredits = storedShape(forumData(gathering()))
  invalidCredits.forums[0].sessions[0].speakerCredits = 'Two\nlines'
  for (const raw of ['{', 'null', '{"events":[{}],"profiles":[]}', '{"events":[],"profiles":[]}',
    ...[storedShape(invalidAvailability), invalidMembership, invalidCredits].map(snapshot => JSON.stringify(snapshot))]) {
    storage.setItem(key, raw)
    assert.throws(() => repo.read(), /unreadable/)
    await assert.rejects(repo.update(add('b')), /unreadable/)
    assert.equal(storage.getItem(key), raw)
  }
})

test('current conference and identity keys start fresh and persist independently', async () => {
  const storage = new TestStorage()
  const formerConferenceKey = 'open-online-forum.conferences.v1'
  const formerIdentityKey = 'open-online-forum.identity.v1'
  const timeZoneKey = 'open-online-forum.display-time-zone'
  const formerConference = JSON.stringify(storedShape(add('former')(seed())))
  storage.setItem(formerConferenceKey, formerConference)
  storage.setItem(formerIdentityKey, '"former"')
  storage.setItem(timeZoneKey, 'Europe/Paris')

  const identity = new BrowserIdentityProvider(storage, 'a')
  const repo = new BrowserForumSnapshotStore(storage, seed())
  assert.deepEqual(repo.read(), seed())
  assert.equal(identity.current(), 'a')
  identity.select('b')
  const saved = await repo.update(add('b'))
  assert.equal(new BrowserIdentityProvider(storage, 'a').current(), 'b')
  assert.equal(storage.getItem('open-online-forum.identity.v2'), '"b"')
  identity.select(null)
  assert.equal(new BrowserIdentityProvider(storage, 'a').current(), null)
  assert.deepEqual(repo.read(), saved)
  assert.deepEqual(JSON.parse(storage.getItem(key)!), storedShape(saved))
  assert.equal(storage.getItem(formerConferenceKey), formerConference)
  assert.equal(storage.getItem(formerIdentityKey), '"former"')
  assert.equal(storage.getItem(timeZoneKey), 'Europe/Paris')
})
