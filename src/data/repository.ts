import { formats } from '../core/model.ts'
import type { Availability, ForumData, ForumEvent, Interval } from '../core/model.ts'
import { forumsFromEvents, projectEditionSessions } from '../core/forumPlanning.ts'
import type { ConferenceData } from '../core/forumPlanning.ts'
import { isUtcDateRange, mergeIntervals } from '../core/time.ts'
import { refreshAssemblyDefaults } from './assemblySeedMigration.ts'

export type { ForumData } from '../core/model.ts'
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
const positiveInteger: Check = value => typeof value === 'number' && Number.isSafeInteger(value) && value > 0
const missing: Check = value => value === undefined
const sessions = array(record({
  id: string, title: string, description: string, format, ownerId: string, speakers: strings, interested: strings,
  comments: array(record({ id: string, personId: string, text: string, createdAt: instant })),
}))
const windowShape = record({ ...interval, id: string, label: string, dateOnly: value => value === undefined || value === true })
const window: Check = value => {
  if (!windowShape(value)) return false
  const saved = value as ForumEvent['windows'][number]
  return !saved.dateOnly || isUtcDateRange(saved)
}
const round = record({
  slots: array(record({ ...interval, id: string, roomId: string, format, capacity: positiveInteger })),
  blocks: array(record({ ...interval, id: string, title: string, kind: oneOf(['opening', 'closing', 'plenary', 'break']) })),
})

const eventFields = {
  id: string, title: string, description: string, organizerIds: strings,
  phase: oneOf(['gathering', 'planning', 'booking', 'extension', 'live']),
  windows: array(window),
  rooms: array(record({ id: string, name: string, formats: array(format), kind: oneOf(['room', 'poster-hall']), destination: string })),
  published: round, draft: round, bookings: array(record({ sessionId: string, slotId: string })), meetingUrl: string,
}
const profiles = array(record({ id: string, name: string, handle: string }))
const intervals = array(record(interval))
const availability = array(record({ personId: string, ranges: intervals, answered: intervals }))
const snapshot = record({
  profiles, availability,
  forums: array(record({ id: string, title: string, description: string, organizerIds: strings,
    editionIds: strings, sessions, sessionTarget: positiveInteger })),
  events: array(record({ ...eventFields, availabilityRespondents: strings, sessionIds: strings, sessions: missing })),
})

type StoredForumData = Omit<ForumData, 'events'> & { events: Omit<ForumEvent, 'sessions'>[] }
const calendarSnapshot = record({
  profiles, availability, forums: missing,
  events: array(record({ ...eventFields, availabilityRespondents: strings, sessions })),
})
type LegacyVote = { personId: string; windowId: string; ranges: Interval[] }
type LegacyForumData = Omit<ConferenceData, 'availability' | 'events'> & {
  events: (Omit<ConferenceData['events'][number], 'availabilityRespondents'> & { availability: LegacyVote[] })[]
}

const legacySnapshot = record({
  profiles, forums: missing, availability: missing,
  events: array(record({ ...eventFields, sessions, availability: array(record({ personId: string, windowId: string, ranges: intervals })) })),
})

function migrateAvailability(saved: LegacyForumData): ConferenceData {
  const calendars = new Map<string, Availability>()
  const events = saved.events.map(({ availability, ...event }) => {
    const respondents = new Set<string>()
    for (const vote of availability) {
      const { personId, windowId, ranges } = vote
      respondents.add(personId)
      const calendar: Availability = calendars.get(personId) ?? { personId, ranges: [], answered: [] }
      calendar.ranges.push(...ranges.map(({ start, end }) => ({ start, end })))
      const window = event.windows.find(item => item.id === windowId)
      if (window) calendar.answered.push({ start: window.start, end: window.end })
      calendars.set(personId, calendar)
    }
    return { ...event, availabilityRespondents: [...respondents] }
  })
  const availability = [...calendars.values()].map(calendar => ({
    ...calendar,
    ranges: mergeIntervals(calendar.ranges),
    answered: mergeIntervals([...calendar.answered, ...calendar.ranges]),
  }))
  return { ...saved, events, availability }
}

function restoreForumSnapshot(data: StoredForumData): ForumData {
  const unique = (ids: string[]) => ids.length === new Set(ids).size
  const storedEditionIds = data.events.map(event => event.id)
  const groupedEditionIds = data.forums.flatMap(forum => forum.editionIds)
  const invalid = !data.forums.length || !unique(data.forums.map(forum => forum.id)) ||
    !unique(storedEditionIds) || !unique(groupedEditionIds) || groupedEditionIds.length !== storedEditionIds.length ||
    groupedEditionIds.some(id => !storedEditionIds.includes(id)) ||
    data.forums.some(forum => !unique(forum.sessions.map(session => session.id))) ||
    data.events.some(event => !unique(event.sessionIds) || event.bookings.some(booking => !event.sessionIds.includes(booking.sessionId)))
  if (invalid) throw new Error('Saved conference data has an unreadable structure.')
  return projectEditionSessions({ ...data, events: data.events.map(event => ({ ...event, sessions: [] })) })
}

function storeForumSnapshot(data: ForumData): StoredForumData {
  return { ...data, events: data.events.map(({ sessions, ...edition }) => edition) }
}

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
    if (snapshot(value)) return restoreForumSnapshot(value as StoredForumData)
    const saved = calendarSnapshot(value) ? value as ConferenceData : legacySnapshot(value) ? migrateAvailability(value as LegacyForumData) : null
    if (!saved?.events.length)
      throw new Error('Saved conference data has an unreadable structure.')
    for (const event of saved.events) delete (event as ConferenceData['events'][number] & { timezone?: unknown }).timezone
    refreshAssemblyDefaults(saved.events, this.seed.events)
    return forumsFromEvents(saved, this.seed.forums)
  }

  async update(change: Change): Promise<ForumData> {
    const write = () => {
      const next = change(this.read())
      this.storage.setItem(conferenceKey, JSON.stringify(storeForumSnapshot(next)))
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
