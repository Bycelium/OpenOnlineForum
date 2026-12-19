import assert from 'node:assert/strict'
import test from 'node:test'
import { createSimulation, simulationTimeZoneKey } from './store_demo.ts'
import { seed } from './seed_demo.ts'
import { organizerId, simulationResults } from './simulate_forum.ts'
import { BrowserForumSnapshotStore, BrowserIdentityProvider } from '../src/open_forum/store_forum.ts'
import { applyForumCommand } from '../src/open_forum/apply_forum_command.ts'
import type { Command } from '../src/open_forum/data.ts'
import type { Round } from '../src/view_programme/model.ts'
import { editionStage } from '../src/plan_edition/edition_stage.ts'

class TestStorage implements Storage {
  private entries = new Map<string, string>()
  get length() { return this.entries.size }
  key(index: number) { return [...this.entries.keys()][index] ?? null }
  clear() { this.entries.clear() }
  getItem(key: string) { return this.entries.get(key) ?? null }
  setItem(key: string, value: string) { this.entries.set(key, value) }
  removeItem(key: string) { this.entries.delete(key) }
}

const now = () => Date.parse('2030-01-01T00:00:00Z')

test('an organizer simulation starts empty, resumes separately, and resets only its own state', async () => {
  const storage = new TestStorage()
  const formerConferenceKey = 'open-online-forum.organizer-simulation.conferences.v1'
  const formerIdentityKey = 'open-online-forum.organizer-simulation.identity.v1'
  storage.setItem(formerConferenceKey, '{')
  storage.setItem(formerIdentityKey, 'null')
  storage.setItem(simulationTimeZoneKey, 'America/New_York')
  const regular = new BrowserForumSnapshotStore(storage, seed)
  const regularIdentity = new BrowserIdentityProvider(storage, null)
  regularIdentity.select(seed.profiles[0].id)
  await regular.update(data => ({ ...data, profiles: [...data.profiles, { id: 'reader', name: 'Reader', handle: 'reader.test' }] }))
  const untouched = regular.read()

  const simulation = createSimulation(storage, now)
  assert.equal(simulation.identity.current(), organizerId)
  assert.deepEqual(simulation.conferences.read().events, [])
  assert.deepEqual(simulation.conferences.read().forums[0].sessions, [])
  assert.equal(storage.getItem(simulationTimeZoneKey), 'America/New_York')
  const started = await simulation.addSessions()
  simulation.identity.select(null)
  storage.setItem('open-online-forum.display-time-zone', 'Europe/Paris')
  assert.equal(started.forums[0].sessions.length, 10)
  assert.equal(started.availability.length, 10)
  assert.ok(storage.getItem('open-online-forum.organizer-simulation.conferences.v2'))
  assert.equal(storage.getItem('open-online-forum.organizer-simulation.identity.v2'), 'null')

  const reopened = createSimulation(storage, now)
  assert.equal(reopened.identity.current(), null)
  assert.deepEqual(reopened.conferences.read(), started)
  await reopened.reset()
  assert.equal(simulation.identity.current(), organizerId)
  assert.deepEqual(simulation.conferences.read().events, [])
  assert.deepEqual(simulation.conferences.read().forums[0].sessions, [])
  assert.equal(storage.getItem(simulationTimeZoneKey), null)
  assert.equal(storage.getItem('open-online-forum.display-time-zone'), 'Europe/Paris')
  assert.equal(storage.getItem(formerConferenceKey), '{')
  assert.equal(storage.getItem(formerIdentityKey), 'null')
  assert.deepEqual(regular.read(), untouched)
  assert.equal(regularIdentity.current(), seed.profiles[0].id)
})

test('only publishing new bookable slots simulates replies within the saved update', async () => {
  const storage = new TestStorage()
  let draws = 0
  let instant = now()
  const clock = () => instant
  const simulation = createSimulation(storage, clock, () => { draws++; return 0.5 })
  const { conferences } = simulation
  const editionId = 'test-edition'
  const save = (command: Command) => conferences.update(data => applyForumCommand(data, editionId, organizerId, command, clock()))
  const started = await simulation.addSessions()
  await save({ type: 'create-edition', forumId: started.forums[0].id, id: editionId })
  const planning = await save({ type: 'begin-planning' })
  assert.equal(planning.events[0].meetingUrl, 'https://example.org/venue')
  await assert.rejects(save({ type: 'publish' }), /publish/)
  const roomId = planning.events[0].rooms[0].id
  const at = (time: string) => `2030-01-02T${time}:00Z`
  const firstRound: Round = {
    blocks: [
      { id: 'opening', kind: 'opening', title: 'Opening', start: at('12:45'), end: at('13:00') },
      { id: 'closing', kind: 'closing', title: 'Closing', start: at('16:00'), end: at('16:15') },
    ],
    slots: [{ id: 'first', roomId, format: 'talk', capacity: 1, start: at('13:00'), end: at('13:30') }],
  }
  const beforePublish = draws
  await save({ type: 'draft', round: firstRound })
  assert.equal(conferences.read().events[0].bookings.length, 0)
  assert.equal(draws, beforePublish)

  const first = await save({ type: 'publish' })
  const firstResults = simulationResults(first, editionId, now())
  assert.equal(firstResults.invited, 10)
  assert.equal(firstResults.responded, 7)
  assert.equal(firstResults.booked, 1)
  assert.deepEqual(createSimulation(storage, now).conferences.read(), first)
  const afterFirst = draws
  await assert.rejects(simulation.addSessions(), /already opened/)
  await assert.rejects(save({ type: 'publish' }), /phase/)
  await save({ type: 'meeting', url: 'https://forum.example.org' })
  await save({ type: 'begin-extension' })
  await save({ type: 'end-empty-extension' })
  await save({ type: 'begin-extension' })
  await save({ type: 'draft', round: { slots: [], blocks: [
    { id: 'break', kind: 'break', title: 'Break', start: at('15:00'), end: at('15:15') },
  ] } })
  const blocksOnly = await save({ type: 'publish' })
  assert.deepEqual(simulationResults(blocksOnly, editionId, now()), firstResults)
  assert.equal(draws, afterFirst)

  await save({ type: 'begin-extension' })
  await save({ type: 'draft', round: { slots: [
    { ...firstRound.slots[0], id: 'second', start: at('13:30'), end: at('14:00') },
  ], blocks: [] } })
  const extended = await save({ type: 'publish' })
  const extensionResults = simulationResults(extended, editionId, now())
  assert.equal(extensionResults.responded, firstResults.responded)
  assert.equal(extensionResults.booked, 2)
  assert.deepEqual(extended.events[0].bookings[0], first.events[0].bookings[0])
  assert.deepEqual(createSimulation(storage, now).conferences.read(), extended)

  const afterExtension = draws
  instant = Date.parse(at('12:45'))
  const opened = conferences.read()
  assert.equal(editionStage(opened.events[0], clock()), 'live')
  assert.deepEqual(simulationResults(opened, editionId, clock()), extensionResults)
  await assert.rejects(simulation.addSessions(), /already opened/)
  assert.equal(draws, afterExtension)

  instant = Date.parse(at('16:15'))
  assert.equal(editionStage(conferences.read().events[0], clock()), 'past')
  const nextBatch = await simulation.addSessions()
  assert.equal(nextBatch.forums[0].sessions.length, 20)
  assert.deepEqual(nextBatch.events[0].bookings, extended.events[0].bookings)
})
