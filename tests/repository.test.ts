import test from 'node:test'
import assert from 'node:assert/strict'
import { applyForumCommand, availabilityForInterval, availabilityParticipants } from '../src/core/actions.ts'
import { forumsFromEvents } from '../src/core/forumPlanning.ts'
import type { ConferenceData } from '../src/core/forumPlanning.ts'
import type { Interval } from '../src/core/model.ts'
import { BrowserConferenceRepository, BrowserIdentityProvider, MemoryConferenceRepository } from '../src/data/repository.ts'
import type { ForumData } from '../src/data/repository.ts'
import { seed as demoSeed } from '../src/data/seed.ts'

class TestStorage implements Storage {
  private entries = new Map<string, string>()
  get length() { return this.entries.size }
  key(index: number) { return [...this.entries.keys()][index] ?? null }
  clear() { this.entries.clear() }
  getItem(key: string) { return this.entries.get(key) ?? null }
  setItem(key: string, value: string) { this.entries.set(key, value) }
  removeItem(key: string) { this.entries.delete(key) }
}

const legacySeed = (): ConferenceData => ({
  profiles: [{ id: 'a', name: 'Amy', handle: 'amy.test' }],
  availability: [],
  events: [{
    id: 'e', title: 'Local gathering', description: '', phase: 'gathering', organizerIds: ['a'],
    windows: [], availabilityRespondents: [], sessions: [], rooms: [], published: { slots: [], blocks: [] },
    draft: { slots: [], blocks: [] }, bookings: [], meetingUrl: '',
  }],
})
const seed = () => forumsFromEvents(legacySeed())
const add = (id: string) => <Data extends ConferenceData>(data: Data): Data => ({
  ...data, profiles: [...data.profiles, { id, name: id, handle: id + '.test' }],
})

function legacyDemo(): ConferenceData {
  const { profiles, availability, events } = structuredClone(demoSeed)
  return { profiles, availability, events: events.map(({ sessionIds, ...event }) => event) }
}

function storedShape(data: ForumData) {
  return { ...data, events: data.events.map(({ sessions, ...edition }) => edition) }
}

function originalBookingDemo(): ConferenceData {
  const saved = legacyDemo()
  const [assembly] = saved.events
  assembly.sessions = assembly.sessions.filter(session => !['replication-credit', 'software-maintenance'].includes(session.id))
  assembly.bookings = assembly.bookings.filter(booking => booking.sessionId !== 'software-maintenance')
  assembly.published.slots = assembly.published.slots.filter(slot => slot.id !== 'talk-second-day-parallel')
  return saved
}

test('memory repository owns its seed and rolls back a failed change', async () => {
  const initial = seed()
  const repo = new MemoryConferenceRepository(initial)
  initial.profiles.pop()
  const first = repo.read()
  first.profiles[0].name = 'edited'
  assert.equal(repo.read().profiles[0].name, 'Amy')
  await assert.rejects(repo.update(data => {
    data.profiles.length = 0
    throw new Error('failed')
  }), /failed/)
  const changed = await repo.update(add('b'))
  changed.profiles.length = 0
  assert.deepEqual(repo.read().profiles.map(p => p.id), ['a', 'b'])
})

test('browser repositories read latest changes and concurrently preserve updates', async () => {
  const storage = new TestStorage()
  const one = new BrowserConferenceRepository(storage, seed())
  const two = new BrowserConferenceRepository(storage, seed())
  await Promise.all([one.update(add('b')), two.update(add('c'))])
  assert.deepEqual(one.read().profiles.map(p => p.id).sort(), ['a', 'b', 'c'])
  assert.deepEqual(two.read(), one.read())
  await assert.rejects(one.update(() => { throw new Error('booking rejected') }), /rejected/)
  assert.equal(two.read().profiles.length, 3)
})

test('browser storage preserves named date periods and older exact windows', async () => {
  const storage = new TestStorage()
  const original = legacySeed()
  const timedWindow = { id: 'old', label: 'Thursday afternoon', start: '2027-01-14T12:00:00Z', end: '2027-01-14T16:00:00Z' }
  original.events[0].windows = [timedWindow]
  const key = 'open-online-forum.conferences.v1'
  storage.setItem(key, JSON.stringify(original))
  const period = { id: 'mid-january', label: 'Mid-January', dateOnly: true as const,
    start: '2027-01-11T00:00:00Z', end: '2027-01-18T00:00:00Z' }
  const repo = new BrowserConferenceRepository(storage, seed())

  await repo.update(data => applyForumCommand(data, 'e', 'a', { type: 'window', window: period }))
  assert.deepEqual(new BrowserConferenceRepository(storage, seed()).read().events[0].windows, [timedWindow, period])
})

test('concurrent browser updates persist one canonical proposal and independent edition memberships', async () => {
  const storage = new TestStorage()
  const first = new BrowserConferenceRepository(storage, demoSeed)
  const second = new BrowserConferenceRepository(storage, demoSeed)
  const forumId = 'assembly-forum'
  const editionId = 'later'
  const sessionId = 'public-research'
  await first.update(data => applyForumCommand(data, null, 'asha', { type: 'create-edition', forumId, id: editionId, title: 'Later edition' }))
  const stale = second.read()
  await Promise.all([
    first.update(data => applyForumCommand(data, null, 'mira', { type: 'enroll-session', forumId, editionId, sessionId })),
    second.update(data => applyForumCommand(data, null, 'rafael', { type: 'forum-comment', forumId, sessionId, text: 'A shared comment' })),
  ])
  const saved = new BrowserConferenceRepository(storage, demoSeed).read()
  assert.equal(stale.events.find(event => event.id === editionId)?.sessions.length, 0)
  assert.equal(saved.events.find(event => event.id === editionId)?.sessions[0].comments.at(-1)?.text, 'A shared comment')
  assert.equal(saved.events[0].sessions.find(proposal => proposal.id === sessionId)?.comments.at(-1)?.text, 'A shared comment')
  assert.deepEqual(saved.events[0].bookings, stale.events[0].bookings)
  assert.deepEqual(saved.events.find(event => event.id === editionId)?.bookings, [])
  assert.equal(saved.events.find(event => event.id === 'roundtable')?.sessionIds?.includes(sessionId), false)
  const raw = JSON.parse(storage.getItem('open-online-forum.conferences.v1')!)
  assert.ok(raw.events.every((event: Record<string, unknown>) => !('sessions' in event)))
  assert.equal(raw.forums[0].sessions.filter((proposal: { id: string }) => proposal.id === sessionId).length, 1)
})

test('browser repositories merge concurrent calendar edits across conferences and profiles', async () => {
  const storage = new TestStorage()
  const initial = add('b')(legacySeed())
  initial.events.push({ ...initial.events[0], id: 'other', organizerIds: [] })
  const one = new BrowserConferenceRepository(storage, forumsFromEvents(initial))
  const two = new BrowserConferenceRepository(storage, forumsFromEvents(initial))
  const first = { start: '2027-01-01T13:00:00Z', end: '2027-01-01T13:15:00Z' }
  const later = { start: '2027-01-08T13:00:00Z', end: '2027-01-08T13:15:00Z' }
  const edit = (eventId: string, actorId: string, available: boolean, range: Interval) => (data: ForumData) =>
    applyForumCommand(data, eventId, actorId, { type: 'edit-availability', available, ranges: [range] })

  await Promise.all([
    one.update(edit('e', 'a', true, first)),
    two.update(edit('other', 'a', true, later)),
    two.update(edit('other', 'b', false, first)),
  ])

  const saved = one.read()
  assert.deepEqual(saved, two.read())
  assert.deepEqual(saved.availability, [
    { personId: 'a', ranges: [first, later], answered: [first, later] },
    { personId: 'b', ranges: [], answered: [first] },
  ])
  assert.deepEqual(saved.events.map(event => event.availabilityRespondents), [['a'], ['a', 'b']])
  assert.deepEqual(availabilityForInterval(saved.availability, first, availabilityParticipants(saved.events[0])), {
    full: 1, partial: 0, unavailable: 0, unknown: 0,
  })
})

test('saved Assembly snapshots refresh original copy while preserving participant and programme changes', async () => {
  const storage = new TestStorage()
  const key = 'open-online-forum.conferences.v1'
  const expected = add('visitor')(legacyDemo())
  const assembly = expected.events.find(event => event.id === 'assembly')!
  const featured = assembly.sessions.find(session => session.id === 'public-research')!
  const panel = assembly.sessions.find(session => session.id === 'community-archives')!
  const closing = assembly.published.blocks.find(block => block.id === 'closing')!
  const originalTitle = 'Research that others can run'
  const originalDescription = 'A case study in turning a one-off analysis into a reproducible research package. We’ll trace the choices that made a climate dataset and its processing pipeline usable by another lab.'
  const originalComment = 'I’d like to hear how the team handled versioning for the input datasets.'

  assembly.phase = 'extension'
  assembly.meetingUrl = 'https://meeting.example.org/'
  assembly.bookings.find(booking => booking.sessionId === featured.id)!.slotId = 'talk-later'
  featured.interested = ['visitor']
  featured.comments.push({ id: 'visitor-comment', personId: 'visitor', text: originalComment, createdAt: '2027-08-10T15:30:00Z' })
  panel.description = 'A local rewrite of the panel description.'
  assembly.sessions.push({
    id: 'visitor-session', ownerId: 'visitor', title: originalTitle, description: originalDescription,
    format: 'talk', interested: [], speakers: [], comments: [],
  })
  closing.start = '2027-09-20T18:00:00Z'
  closing.end = '2027-09-20T18:30:00Z'
  assembly.draft.blocks.push({
    id: 'draft-closing', kind: 'closing', title: 'Closing plenary',
    start: '2027-09-20T18:30:00Z', end: '2027-09-20T19:00:00Z',
  })
  expected.events.find(event => event.id === 'roundtable')!.title = 'A custom roundtable title'

  const saved = structuredClone(expected)
  const savedAssembly = saved.events.find(event => event.id === 'assembly')!
  savedAssembly.title = 'Open Science Assembly'
  savedAssembly.description = 'A working meeting on reproducible research, shared infrastructure, and the communities that sustain them.'
  const savedFeatured = savedAssembly.sessions.find(session => session.id === featured.id)!
  savedFeatured.title = originalTitle
  savedFeatured.description = originalDescription
  savedFeatured.comments[0].text = originalComment
  savedAssembly.sessions.find(session => session.id === panel.id)!.title = 'Who maintains the open record?'
  savedAssembly.published.blocks.find(block => block.id === 'opening')!.title = 'Opening plenary'
  savedAssembly.published.blocks.find(block => block.id === 'closing')!.title = 'Closing plenary'
  storage.setItem(key, JSON.stringify(saved))

  const repo = new BrowserConferenceRepository(storage, demoSeed)
  assert.deepEqual(repo.read(), forumsFromEvents(expected))
  assert.deepEqual(repo.read(), forumsFromEvents(expected))
  assert.equal(storage.getItem(key), JSON.stringify(saved))

  await repo.update(data => {
    const current = data.events.find(event => event.id === 'assembly')!
    current.published.blocks.find(block => block.id === 'closing')!.title = 'Local wrap-up'
    return data
  })
  closing.title = 'Local wrap-up'
  assert.deepEqual(JSON.parse(storage.getItem(key)!), storedShape(forumsFromEvents(expected)))
  assert.deepEqual(new BrowserConferenceRepository(storage, demoSeed).read(), forumsFromEvents(expected))
})

test('saved flagship rooms refresh their original labels and preserve custom room data', async () => {
  const storage = new TestStorage()
  const key = 'open-online-forum.conferences.v1'
  const repo = new BrowserConferenceRepository(storage, demoSeed)
  const expected = legacyDemo()
  const [assembly] = expected.events
  assert.deepEqual(assembly.rooms.map(({ id, name }) => [id, name]), [
    ['assembly-room', 'Main stage'], ['field-station', 'Room 1'],
    ['methods-lab', 'Room 2'], ['poster-gallery', 'Room 3'],
  ])
  assembly.rooms[0].destination = 'Custom venue room'
  assembly.draft.slots.push({ ...assembly.published.slots[0], id: 'local-draft' })
  assembly.bookings[0].slotId = 'talk-later'

  const legacy = structuredClone(expected)
  const [savedAssembly] = legacy.events
  for (const names of [
    ['Assembly Room', 'Field Station', 'Methods Lab', 'Poster Gallery'],
    ['Main', 'Panel 1', 'Panel 2', 'Panel 3'],
  ]) {
    savedAssembly.rooms.forEach((room, index) => { room.name = names[index] })
    storage.setItem(key, JSON.stringify(legacy))
    assert.deepEqual(repo.read(), forumsFromEvents(expected))
    assert.equal(storage.getItem(key), JSON.stringify(legacy))
  }

  savedAssembly.rooms[1].name = 'Working Group Room'
  assembly.rooms[1].name = 'Working Group Room'
  storage.setItem(key, JSON.stringify(legacy))
  assert.deepEqual(repo.read(), forumsFromEvents(expected))
  await repo.update(add('visitor'))
  assert.deepEqual(JSON.parse(storage.getItem(key)!), storedShape(add('visitor')(forumsFromEvents(expected))))
})

test('saved Booking demos gain the replication example and keep their existing bookings', async () => {
  const storage = new TestStorage()
  const key = 'open-online-forum.conferences.v1'
  const legacy = originalBookingDemo()
  const [savedAssembly] = legacy.events
  savedAssembly.description = 'Explore peer review after publication, how to tell whether a field has made progress, and how scientific work can earn funding. Bring an idea or an experiment you’re already running, or join to listen and discuss.'
  savedAssembly.bookings.push({ sessionId: 'data-stewards', slotId: 'workshop-second-day' })
  storage.setItem(key, JSON.stringify(legacy))

  const expected = structuredClone(legacy)
  expected.events[0].description = demoSeed.events[0].description
  expected.events[0].sessions.push(demoSeed.events[0].sessions.find(session => session.id === 'replication-credit')!)
  expected.events[0].published.slots.push(demoSeed.events[0].published.slots.find(slot => slot.id === 'talk-second-day-parallel')!)
  const repo = new BrowserConferenceRepository(storage, demoSeed)
  assert.deepEqual(repo.read(), forumsFromEvents(expected))
  assert.equal(storage.getItem(key), JSON.stringify(legacy))

  await repo.update(add('visitor'))
  assert.deepEqual(repo.read(), add('visitor')(forumsFromEvents(expected)))
  assert.deepEqual(JSON.parse(storage.getItem(key)!), storedShape(repo.read()))
})

test('booking example migration leaves frozen events and customized or incomplete schedules alone', () => {
  const changes: Record<string, (event: ConferenceData['events'][number]) => void> = {
    'frozen programme': event => {
      event.phase = 'live'
      event.published.blocks.find(block => block.id === 'opening')!.title = 'Opening plenary'
    },
    'extension in progress': event => { event.phase = 'extension' },
    'custom event': event => { event.title = 'Custom conference' },
    'custom description': event => { event.description = 'Local conference description.' },
    'missing published slot': event => { event.published.slots = event.published.slots.filter(slot => slot.id !== 'talk-later') },
    'conflicting slot': event => {
      const slot = event.published.slots.find(item => item.id === 'workshop-second-day')!
      slot.start = '2027-09-17T13:30:00Z'
      slot.end = '2027-09-17T14:00:00Z'
    },
    'incompatible room': event => { event.rooms.find(room => room.id === 'methods-lab')!.formats = ['workshop'] },
    'narrowed window': event => { event.windows.find(window => window.id === 'assembly-two')!.start = '2027-09-17T14:00:00Z' },
    'removed example slot': event => { event.sessions.push(demoSeed.events[0].sessions.find(session => session.id === 'replication-credit')!) },
  }
  for (const [label, change] of Object.entries(changes)) {
    const legacy = originalBookingDemo()
    change(legacy.events[0])
    const storage = new TestStorage()
    storage.setItem('open-online-forum.conferences.v1', JSON.stringify(legacy))
    assert.deepEqual(new BrowserConferenceRepository(storage, demoSeed).read(), forumsFromEvents(legacy), label)
  }
})

test('legacy event timezones leave saved instants and participant changes intact', async () => {
  const storage = new TestStorage()
  const key = 'open-online-forum.conferences.v1'
  const expected = add('visitor')(legacyDemo())
  const [assembly, roundtable] = expected.events
  assembly.windows[0].start = '2027-09-16T09:00:00-04:00'
  assembly.bookings[0].slotId = 'talk-later'
  assembly.availabilityRespondents.push('visitor')
  expected.availability.push({
    personId: 'visitor', answered: [{ start: assembly.windows[0].start, end: assembly.windows[0].end }], ranges: [{
      start: '2027-09-16T15:00:00Z', end: '2027-09-16T16:00:00Z',
    }],
  })
  roundtable.sessions[0].title = 'Locally edited session title'
  const legacy = JSON.stringify({ ...expected, events: [
    { ...assembly, timezone: 'America/New_York' },
    { ...roundtable, timezone: 'Europe/London' },
  ] })
  storage.setItem(key, legacy)
  new BrowserIdentityProvider(storage, null).select('visitor')

  const repo = new BrowserConferenceRepository(storage, demoSeed)
  assert.deepEqual(repo.read(), forumsFromEvents(expected))
  assert.equal(storage.getItem(key), legacy)

  await repo.update(add('new-person'))
  assert.deepEqual(JSON.parse(storage.getItem(key)!), storedShape(add('new-person')(forumsFromEvents(expected))))
  assert.equal(new BrowserIdentityProvider(storage, null).current(), 'visitor')
})

test('legacy conference votes migrate once into shared calendars with known coverage and scoped respondents', async () => {
  const storage = new TestStorage()
  const key = 'open-online-forum.conferences.v1'
  const initial = add('b')(legacySeed())
  const { availabilityRespondents: _respondents, ...event } = initial.events[0]
  const first = { id: 'first', label: 'Edited window', start: '2027-09-16T08:00:00-04:00', end: '2027-09-16T14:00:00Z' }
  const second = { id: 'second', label: 'Overlapping window', start: '2027-09-16T13:00:00Z', end: '2027-09-16T16:00:00Z' }
  const firstMark = { start: '2027-09-16T12:30:00Z', end: '2027-09-16T13:15:00Z' }
  const secondMark = { start: '2027-09-16T13:15:00Z', end: '2027-09-16T13:30:00Z' }
  const saved = JSON.stringify({ profiles: initial.profiles, events: [
    { ...event, windows: [first], availability: [{ personId: 'a', windowId: first.id, ranges: [firstMark] }] },
    { ...event, id: 'other', organizerIds: [], windows: [second], availability: [
      { personId: 'a', windowId: second.id, ranges: [secondMark] },
      { personId: 'b', windowId: second.id, ranges: [] },
    ] },
  ] })
  storage.setItem(key, saved)
  const identity = new BrowserIdentityProvider(storage, null)
  identity.select('b')

  const repo = new BrowserConferenceRepository(storage, forumsFromEvents(initial))
  const migrated = repo.read()
  assert.deepEqual(migrated.availability, [
    {
      personId: 'a', ranges: [{ start: firstMark.start, end: secondMark.end }],
      answered: [{ start: first.start, end: second.end }],
    },
    { personId: 'b', ranges: [], answered: [{ start: second.start, end: second.end }] },
  ])
  assert.deepEqual(migrated.events.map(item => item.availabilityRespondents), [['a'], ['a', 'b']])
  assert.deepEqual(migrated.events.map(item => item.windows), [[first], [second]])
  assert.equal(availabilityForInterval(migrated.availability, secondMark, ['a', 'b']).full, 1)
  assert.equal(availabilityForInterval(migrated.availability, secondMark, ['a', 'b']).unavailable, 1)
  assert.equal(availabilityForInterval(migrated.availability, firstMark, ['b']).unknown, 1)
  assert.equal(storage.getItem(key), saved)

  await repo.update(add('visitor'))
  assert.deepEqual(JSON.parse(storage.getItem(key)!), storedShape(add('visitor')(migrated)))
  assert.deepEqual(repo.read(), add('visitor')(migrated))
  assert.equal(identity.current(), 'b')
})

test('the Assembly default meeting link fills an old blank link and leaves other events configurable', async () => {
  const storage = new TestStorage()
  const key = 'open-online-forum.conferences.v1'
  const repo = new BrowserConferenceRepository(storage, demoSeed)
  const conferenceUrl = 'https://forum.bycelium.com/'
  assert.equal(repo.read().events.find(event => event.id === 'assembly')?.meetingUrl, conferenceUrl)

  const legacy = legacyDemo()
  legacy.events.find(event => event.id === 'assembly')!.meetingUrl = ''
  storage.setItem(key, JSON.stringify(legacy))
  const refreshed = repo.read()
  assert.equal(refreshed.events.find(event => event.id === 'assembly')?.meetingUrl, conferenceUrl)
  assert.equal(refreshed.events.find(event => event.id === 'roundtable')?.meetingUrl, '')
  assert.equal(storage.getItem(key), JSON.stringify(legacy))
  await repo.update(add('visitor'))
  assert.deepEqual(JSON.parse(storage.getItem(key)!), storedShape(add('visitor')(refreshed)))
})

test('unreadable saves raise errors and are preserved when an update fails', async () => {
  const storage = new TestStorage()
  const repo = new BrowserConferenceRepository(storage, seed())
  await repo.update(add('b'))
  const key = storage.key(0)!
  const invalidWindow = legacySeed()
  invalidWindow.events[0].windows.push({ id: 'invalid', label: 'Invalid window', start: 'no instant', end: '2027-09-16T13:00:00Z' })
  for (const raw of ['{', 'null', '{"events":[{}],"profiles":[]}', '{"events":[],"profiles":[]}', JSON.stringify(invalidWindow)]) {
    storage.setItem(key, raw)
    assert.throws(() => repo.read(), /unreadable/)
    await assert.rejects(repo.update(add('b')), /unreadable/)
    assert.equal(storage.getItem(key), raw)
  }
})

test('identity selection persists guest mode independently of conference changes', async () => {
  const storage = new TestStorage()
  const identity = new BrowserIdentityProvider(storage, 'a')
  const repo = new BrowserConferenceRepository(storage, seed())
  assert.equal(identity.current(), 'a')
  identity.select('b')
  await repo.update(add('b'))
  assert.equal(new BrowserIdentityProvider(storage, 'a').current(), 'b')
  identity.select(null)
  assert.equal(new BrowserIdentityProvider(storage, 'a').current(), null)
  assert.equal(repo.read().profiles.length, 2)
})
