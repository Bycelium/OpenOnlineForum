import { deferredPanelSpeakerStatuses, formats } from './model.ts'
import type { ForumData } from './data.ts'
import type { ForumRepository, IdentityProvider } from './forum_repository.ts'
import { bindForumRepository } from './local_forum_repository.ts'
import type { ForumSnapshotStore } from './local_forum_repository.ts'
import type { ForumEvent } from '../view_programme/model.ts'
import type { Session } from './model.ts'
import { projectEditionSessions } from './project_sessions.ts'
import { isSpeakerCreditLine } from '../propose_session/speaker_credits.ts'

const conferenceKey = 'open-online-forum.conferences.v2'
const identityKey = 'open-online-forum.identity.v2'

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
const comments = array(record({ id: string, personId: string, text: string, createdAt: instant }))
const panelSpeakerStatus = oneOf(deferredPanelSpeakerStatuses)
const sessionShape = record({
  id: string, title: string, description: string, format, ownerId: string, interested: strings,
  speakerCredits: isSpeakerCreditLine,
  panelSpeakers: value => missing(value) || panelSpeakerStatus(value),
  rerunOf: value => missing(value) || (typeof value === 'string' && value.length > 0),
  comments,
})

const sessions = array(value => {
  if (!sessionShape(value)) return false
  const { format, panelSpeakers, speakerCredits } = value as Session
  return panelSpeakers === undefined || (format === 'panel' && speakerCredits.trim() === '')
})
const round = record({
  slots: array(record({ ...interval, id: string, roomId: string, format, capacity: positiveInteger })),
  blocks: array(record({ ...interval, id: string, title: string, kind: oneOf(['opening', 'closing', 'plenary', 'break']) })),
})
const bookings = array(record({
  sessionId: string, slotId: string, openToSwap: value => missing(value) || typeof value === 'boolean',
  missed: value => missing(value) || value === true,
}))
const slotRequests = array(record({
  personId: string, choice: oneOf(['time', 'rooms']), sessionId: value => missing(value) || string(value),
}))

const eventFields = {
  id: string, organizerIds: strings,
  phase: oneOf(['gathering', 'planning', 'booking', 'extension', 'live']),
  planningStart: (value: unknown) => missing(value) || instant(value),
  rooms: array(record({ id: string, name: string, formats: array(format), kind: oneOf(['room', 'poster-hall']), destination: string })),
  published: round, draft: round, bookings, meetingUrl: string,
  comments: (value: unknown) => missing(value) || comments(value),
  slotRequests: (value: unknown) => missing(value) || slotRequests(value),
}
const profiles = array(record({ id: string, name: string, handle: string }))
const intervals = array(record(interval))
const availability = array(record({ personId: string, ranges: intervals, answered: intervals,
  tentative: value => missing(value) || intervals(value) }))
const snapshot = record({
  profiles, availability,
  forums: array(record({ id: string, title: string, description: string, editionIds: strings, sessions })),
  events: array(record({ ...eventFields, sessionIds: strings, sessions: missing })),
})

type StoredForumData = Omit<ForumData, 'events'> & {
  events: Omit<ForumEvent, 'sessions'>[]
}

function validReruns(sessions: Session[]) {
  const byId = new Map(sessions.map(session => [session.id, session]))
  for (const session of sessions) {
    const visited = new Set([session.id])
    let originalId = session.rerunOf
    while (originalId) {
      const original = byId.get(originalId)
      if (!original || original.ownerId !== session.ownerId || visited.has(originalId)) return false
      visited.add(originalId)
      originalId = original.rerunOf
    }
  }
  return true
}

function restoreForumSnapshot(data: StoredForumData): ForumData {
  const unique = (ids: string[]) => ids.length === new Set(ids).size
  const storedEditionIds = data.events.map(event => event.id)
  const groupedEditionIds = data.forums.flatMap(forum => forum.editionIds)
  const invalid = !data.forums.length || !unique(data.forums.map(forum => forum.id)) ||
    !unique(storedEditionIds) || !unique(groupedEditionIds) || groupedEditionIds.length !== storedEditionIds.length ||
    groupedEditionIds.some(id => !storedEditionIds.includes(id)) ||
    data.forums.some(forum => !unique(forum.sessions.map(session => session.id)) || !validReruns(forum.sessions)) ||
    data.events.some(event => {
      const bookedIds = new Set(event.bookings.map(booking => booking.sessionId))
      return !unique(event.sessionIds) || bookedIds.size !== event.sessionIds.length ||
        event.sessionIds.some(id => !bookedIds.has(id)) ||
        !unique(event.bookings.map(booking => JSON.stringify([booking.sessionId, booking.slotId]))) ||
        event.bookings.some(booking => !event.published.slots.some(slot => slot.id === booking.slotId)) ||
        !unique((event.slotRequests ?? []).map(request => request.personId))
    })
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

export class BrowserForumSnapshotStore implements ForumSnapshotStore {
  private storage: Storage
  private seed: ForumData
  private key: string

  constructor(storage: Storage, seed: ForumData, key = conferenceKey) {
    this.storage = storage
    this.seed = structuredClone(seed)
    this.key = key
  }

  read(): ForumData {
    const raw = this.storage.getItem(this.key)
    if (raw === null) return structuredClone(this.seed)
    const value = readJson(raw, 'conference data')
    if (!snapshot(value)) throw new Error('Saved conference data has an unreadable structure.')
    return restoreForumSnapshot(value as StoredForumData)
  }

  async update(change: (data: ForumData) => ForumData): Promise<ForumData> {
    const write = () => {
      const next = change(this.read())
      this.storage.setItem(this.key, JSON.stringify(storeForumSnapshot(next)))
      return next
    }
    const locks = globalThis.navigator?.locks
    if (locks) return locks.request(this.key, async () => write())
    return write()
  }
}

export function createBrowserForumRepository(storage: Storage, snapshots: ForumSnapshotStore,
  identity: IdentityProvider, now = Date.now): ForumRepository {
  return bindForumRepository(snapshots, identity, now, onChange => {
    const browser = globalThis.window
    const receive = (event: StorageEvent) => {
      if (event.storageArea === storage) onChange()
    }
    browser?.addEventListener('storage', receive)
    return () => browser?.removeEventListener('storage', receive)
  })
}

export class BrowserIdentityProvider implements IdentityProvider {
  private storage: Storage
  private initialId: string | null
  private key: string

  constructor(storage: Storage, initialId: string | null, key = identityKey) {
    this.storage = storage
    this.initialId = initialId
    this.key = key
  }

  current(): string | null {
    const raw = this.storage.getItem(this.key)
    if (raw === null) return this.initialId
    const id = readJson(raw, 'identity')
    if (id !== null && typeof id !== 'string') throw new Error('Saved identity has an unreadable structure.')
    return id
  }

  select(id: string | null): void {
    this.storage.setItem(this.key, JSON.stringify(id))
  }
}
