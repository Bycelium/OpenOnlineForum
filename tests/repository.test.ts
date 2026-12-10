import test from 'node:test'
import assert from 'node:assert/strict'
import { BrowserConferenceRepository, BrowserIdentityProvider, MemoryConferenceRepository } from '../src/data/repository.ts'
import type { ForumData } from '../src/data/repository.ts'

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
    id: 'e', title: 'Local gathering', description: '', phase: 'gathering', timezone: 'UTC', organizerIds: ['a'],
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

test('unreadable saves raise errors and are preserved when an update fails', async () => {
  const storage = new TestStorage()
  const repo = new BrowserConferenceRepository(storage, seed())
  await repo.update(add('b'))
  const key = storage.key(0)!
  const invalidZone = seed()
  invalidZone.events[0].timezone = 'Invalid/Zone'
  for (const raw of ['{', 'null', '{"events":[{}],"profiles":[]}', '{"events":[],"profiles":[]}', JSON.stringify(invalidZone)]) {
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
