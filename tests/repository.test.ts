import test from 'node:test'
import assert from 'node:assert/strict'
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

const seed = (): ForumData => ({
  profiles: [{ id: 'a', name: 'Amy', handle: 'amy.test' }],
  events: [{
    id: 'e', title: 'Local gathering', description: '', phase: 'gathering', organizerIds: ['a'],
    windows: [], availability: [], sessions: [], rooms: [], published: { slots: [], blocks: [] },
    draft: { slots: [], blocks: [] }, bookings: [], meetingUrl: '',
  }],
})
const add = (id: string) => (data: ForumData) => ({
  ...data, profiles: [...data.profiles, { id, name: id, handle: id + '.test' }],
})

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

test('saved Assembly snapshots refresh original copy while preserving participant and programme changes', async () => {
  const storage = new TestStorage()
  const key = 'open-online-forum.conferences.v1'
  const expected = add('visitor')(structuredClone(demoSeed))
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
  assert.deepEqual(repo.read(), expected)
  assert.deepEqual(repo.read(), expected)
  assert.equal(storage.getItem(key), JSON.stringify(saved))

  await repo.update(data => {
    const current = data.events.find(event => event.id === 'assembly')!
    current.published.blocks.find(block => block.id === 'closing')!.title = 'Local wrap-up'
    return data
  })
  closing.title = 'Local wrap-up'
  assert.deepEqual(JSON.parse(storage.getItem(key)!), expected)
  assert.deepEqual(new BrowserConferenceRepository(storage, demoSeed).read(), expected)
})

test('saved flagship rooms refresh their original labels and preserve custom room data', async () => {
  const storage = new TestStorage()
  const key = 'open-online-forum.conferences.v1'
  const repo = new BrowserConferenceRepository(storage, demoSeed)
  const expected = repo.read()
  const [assembly] = expected.events
  assert.deepEqual(assembly.rooms.map(({ id, name }) => [id, name]), [
    ['assembly-room', 'Main'], ['field-station', 'Panel 1'],
    ['methods-lab', 'Panel 2'], ['poster-gallery', 'Panel 3'],
  ])
  assembly.rooms[0].destination = 'Custom venue room'
  assembly.draft.slots.push({ ...assembly.published.slots[0], id: 'local-draft' })
  assembly.bookings[0].slotId = 'talk-later'

  const legacy = structuredClone(expected)
  const [savedAssembly] = legacy.events
  savedAssembly.rooms[0].name = 'Assembly Room'
  savedAssembly.rooms[1].name = 'Field Station'
  savedAssembly.rooms[2].name = 'Methods Lab'
  savedAssembly.rooms[3].name = 'Poster Gallery'
  storage.setItem(key, JSON.stringify(legacy))
  assert.deepEqual(repo.read(), expected)
  assert.equal(storage.getItem(key), JSON.stringify(legacy))

  savedAssembly.rooms[1].name = 'Working Group Room'
  assembly.rooms[1].name = 'Working Group Room'
  storage.setItem(key, JSON.stringify(legacy))
  assert.deepEqual(repo.read(), expected)
  await repo.update(add('visitor'))
  assert.deepEqual(JSON.parse(storage.getItem(key)!), add('visitor')(expected))
})

test('legacy event timezones leave saved instants and participant changes intact', async () => {
  const storage = new TestStorage()
  const key = 'open-online-forum.conferences.v1'
  const expected = add('visitor')(structuredClone(demoSeed))
  const [assembly, roundtable] = expected.events
  assembly.windows[0].start = '2027-09-16T09:00:00-04:00'
  assembly.bookings[0].slotId = 'talk-later'
  assembly.availability.push({
    personId: 'visitor', windowId: 'assembly-one', ranges: [{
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
  assert.deepEqual(repo.read(), expected)
  assert.equal(storage.getItem(key), legacy)

  await repo.update(add('new-person'))
  assert.deepEqual(JSON.parse(storage.getItem(key)!), add('new-person')(expected))
  assert.equal(new BrowserIdentityProvider(storage, null).current(), 'visitor')
})

test('the Assembly default meeting link fills an old blank link and leaves other events configurable', async () => {
  const storage = new TestStorage()
  const key = 'open-online-forum.conferences.v1'
  const repo = new BrowserConferenceRepository(storage, demoSeed)
  const conferenceUrl = 'https://forum.bycelium.com/'
  assert.equal(repo.read().events.find(event => event.id === 'assembly')?.meetingUrl, conferenceUrl)

  const legacy = structuredClone(demoSeed)
  legacy.events.find(event => event.id === 'assembly')!.meetingUrl = ''
  storage.setItem(key, JSON.stringify(legacy))
  const refreshed = repo.read()
  assert.equal(refreshed.events.find(event => event.id === 'assembly')?.meetingUrl, conferenceUrl)
  assert.equal(refreshed.events.find(event => event.id === 'roundtable')?.meetingUrl, '')
  assert.equal(storage.getItem(key), JSON.stringify(legacy))
  await repo.update(add('visitor'))
  assert.deepEqual(JSON.parse(storage.getItem(key)!), add('visitor')(refreshed))
})

test('unreadable saves raise errors and are preserved when an update fails', async () => {
  const storage = new TestStorage()
  const repo = new BrowserConferenceRepository(storage, seed())
  await repo.update(add('b'))
  const key = storage.key(0)!
  const invalidWindow = seed()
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
