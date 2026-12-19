import assert from 'node:assert/strict'
import test from 'node:test'
import type { Profile, Session } from '../open_forum/model.ts'
import { sessionByline, sessionRows } from './filter_sessions.ts'

const profiles: Profile[] = [
  { id: 'mira', name: 'Mira Chen', handle: 'mira.example.org' },
  { id: 'jules', name: 'Jules Okafor', handle: 'jules.example.org' },
]
const sessions: Session[] = [
  { id: 'old', title: 'Review', description: 'Publication', format: 'talk', ownerId: 'mira',
    speakerCredits: '', comments: [], interested: ['jules'] },
  { id: 'middle', title: 'Archive', description: 'Records', format: 'talk', ownerId: 'jules',
    speakerCredits: 'Mira Chen; Dr. Lin Wei (Community Archive)', comments: [], interested: ['mira', 'jules'] },
  { id: 'new', title: 'Methods', description: 'Replication', format: 'poster', ownerId: 'mira',
    speakerCredits: '', comments: [], interested: ['jules'] },
]
const options = { query: '', format: 'all', sort: 'newest', scope: 'all' } as const
const ids = (rows: ReturnType<typeof sessionRows>) => rows.map(({ session }) => session.id)

test('sessions start with the latest proposal and break interest ties by recency', () => {
  assert.deepEqual(ids(sessionRows(sessions, profiles, options)), ['new', 'middle', 'old'])
  assert.deepEqual(ids(sessionRows(sessions, profiles, { ...options, sort: 'interest' })), ['middle', 'new', 'old'])
  assert.deepEqual(sessions.map(session => session.id), ['old', 'middle', 'new'])
})

test('session filters combine text, format and signed-in activity', () => {
  const talkSearch = { ...options, query: '  MIRA ', format: 'talk' } as const
  assert.deepEqual(ids(sessionRows(sessions, profiles, { ...talkSearch, scope: 'mine', actorId: 'mira' })), ['old'])
  assert.deepEqual(ids(sessionRows(sessions, profiles, { ...talkSearch, scope: 'interested', actorId: 'mira' })), ['middle'])
  assert.deepEqual(ids(sessionRows(sessions, profiles, { ...talkSearch, scope: 'mine' })), ['middle', 'old'])
})

test('session bylines preserve the author and free-text credits, including names outside the forum', () => {
  const rows = sessionRows(sessions, profiles, { ...options, query: '  LIN WEI (Community Archive) ' })
  assert.deepEqual(ids(rows), ['middle'])
  assert.deepEqual(rows[0].byline, { author: 'Jules Okafor', speakerCredits: 'Mira Chen; Dr. Lin Wei (Community Archive)' })

  const accountLike = { ...sessions[1], speakerCredits: 'mira' }
  assert.equal(sessionByline(accountLike, profiles).speakerCredits, 'mira')
  const pending = { ...sessions[1], format: 'panel', panelSpeakers: 'later' } as const
  assert.equal(sessionByline(pending, profiles).speakerCredits, '')
  assert.deepEqual(ids(sessionRows([pending], profiles, { ...options, query: 'Lin Wei' })), [])
})
