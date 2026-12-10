import { formats } from '../core/model.ts'
import type { ForumEvent, Profile } from '../core/model.ts'
import { refreshAssemblyCopy } from './assemblyCopyMigration.ts'

export type ForumData = { events: ForumEvent[]; profiles: Profile[] }
type Change = (data: ForumData) => ForumData

export interface ConferenceRepository {
  read(): ForumData
  update(change: Change): Promise<ForumData>
}

export interface IdentityProvider {
  current(): string | null
  select(id: string | null): void
}

const conferenceKey = 'open-online-forum.conferences.v1'
const identityKey = 'open-online-forum.identity.v1'

type Check = (value: unknown) => boolean

const string: Check = value => typeof value === 'string'
const array = (check: Check): Check => value => Array.isArray(value) && value.every(check)
const oneOf = (options: readonly string[]): Check => value => typeof value === 'string' && options.includes(value)
const record = (shape: Record<string, Check>): Check => value => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const fields = value as Record<string, unknown>
  return Object.entries(shape).every(([name, check]) => check(fields[name]))
}
const strings = array(string)
const instant: Check = value => typeof value === 'string' && Number.isFinite(Date.parse(value))
const interval = { start: instant, end: instant }
const format = oneOf(formats)
const round = record({
  slots: array(record({ ...interval, id: string, roomId: string, format,
    capacity: value => typeof value === 'number' && Number.isSafeInteger(value) && value > 0 })),
  blocks: array(record({ ...interval, id: string, title: string, kind: oneOf(['opening', 'closing', 'plenary', 'break']) })),
})

const validTimezone: Check = value => {
  if (typeof value !== 'string') return false
  try {
    new Intl.DateTimeFormat('en', { timeZone: value })
    return true
  } catch {
    return false
  }
}

const snapshot = record({
  profiles: array(record({ id: string, name: string, handle: string })),
  events: array(record({
    id: string, title: string, description: string, timezone: validTimezone, organizerIds: strings,
    phase: oneOf(['gathering', 'planning', 'booking', 'extension', 'live']),
    windows: array(record({ ...interval, id: string, label: string })),
    availability: array(record({ personId: string, windowId: string, ranges: array(record(interval)) })),
    sessions: array(record({
      id: string, title: string, description: string, format, ownerId: string, speakers: strings, interested: strings,
      comments: array(record({ id: string, personId: string, text: string, createdAt: instant })),
    })),
    rooms: array(record({ id: string, name: string, formats: array(format), kind: oneOf(['room', 'poster-hall']), destination: string })),
    published: round, draft: round, bookings: array(record({ sessionId: string, slotId: string })), meetingUrl: string,
  })),
})

function readJson(raw: string, label: string): unknown {
  try {
    return JSON.parse(raw)
  } catch {
    throw new Error(`Saved ${label} contains unreadable JSON.`)
  }
}

export class MemoryConferenceRepository implements ConferenceRepository {
  private data: ForumData

  constructor(seed: ForumData) {
    this.data = structuredClone(seed)
  }

  read(): ForumData {
    return structuredClone(this.data)
  }

  async update(change: Change): Promise<ForumData> {
    this.data = structuredClone(change(this.read()))
    return this.read()
  }
}

export class BrowserConferenceRepository implements ConferenceRepository {
  private storage: Storage
  private seed: ForumData

  constructor(storage: Storage, seed: ForumData) {
    this.storage = storage
    this.seed = structuredClone(seed)
  }

  read(): ForumData {
    const raw = this.storage.getItem(conferenceKey)
    if (raw === null) return structuredClone(this.seed)
    const value = readJson(raw, 'conference data')
    if (!snapshot(value) || !(value as ForumData).events.length)
      throw new Error('Saved conference data has an unreadable structure.')
    const saved = value as ForumData
    refreshAssemblyCopy(saved.events, this.seed.events)
    return saved
  }

  async update(change: Change): Promise<ForumData> {
    const write = () => {
      const next = change(this.read())
      this.storage.setItem(conferenceKey, JSON.stringify(next))
      return next
    }
    const locks = globalThis.navigator?.locks
    if (locks) return locks.request(conferenceKey, async () => write())
    return write()
  }
}

export class BrowserIdentityProvider implements IdentityProvider {
  private storage: Storage
  private initialId: string | null

  constructor(storage: Storage, initialId: string | null) {
    this.storage = storage
    this.initialId = initialId
  }

  current(): string | null {
    const raw = this.storage.getItem(identityKey)
    if (raw === null) return this.initialId
    const id = readJson(raw, 'demo identity')
    if (id !== null && typeof id !== 'string') throw new Error('Saved demo identity has an unreadable structure.')
    return id
  }

  select(id: string | null): void {
    this.storage.setItem(identityKey, JSON.stringify(id))
  }
}
