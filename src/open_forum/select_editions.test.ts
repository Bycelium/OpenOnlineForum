import assert from 'node:assert/strict'
import { test } from 'node:test'
import { publicationWindow } from '../plan_edition/edition_stage.ts'
import { firstRound, fixtureNow, forumData, gathering, instant } from '../../tests/fixtures/forum.ts'
import { nextEditionBoundary, selectEditions } from './select_editions.ts'

const confirmed = { ...gathering(), id: 'confirmed', phase: 'booking' as const, published: firstRound() }
const archive = { ...confirmed, id: 'archive', phase: 'live' as const, published: {
  slots: [], blocks: [{ ...firstRound().blocks[0], start: instant('14:45', '13'), end: instant('15:00', '13') }],
} }
const firstDraft = { ...gathering(), id: 'first-draft', organizerIds: ['amy'] }
const secondDraft = { ...gathering(), id: 'second-draft', organizerIds: ['amy'] }
const otherDraft = { ...gathering(), id: 'other-draft', organizerIds: ['ben'] }
const data = forumData(archive, confirmed, firstDraft, secondDraft, otherDraft)
const forum = { ...data.forums[0], editionIds: data.events.map(event => event.id) }
const inOneForum = { ...data, forums: [forum] }
const defaultView = { eventId: null, forumId: null, organizerPage: false, actorId: 'amy', now: fixtureNow }

test('public navigation prefers the confirmed or live edition and still follows archive links', () => {
  const current = selectEditions(inOneForum, defaultView)
  assert.equal(current.event?.id, confirmed.id)
  assert.deepEqual(current.publicEditions.map(event => event.id), [confirmed.id, archive.id])
  assert.equal(selectEditions(inOneForum, { ...defaultView, eventId: archive.id }).event?.id, archive.id)
  assert.equal(selectEditions(inOneForum, { ...defaultView, eventId: firstDraft.id }).event?.id, confirmed.id)
  assert.equal(selectEditions(inOneForum, { ...defaultView, now: Date.parse(instant('16:15')) }).activeEdition, null)
})

test('organizers find each of their drafts without seeing someone else’s draft on a direct link', () => {
  const organizerView = { ...defaultView, organizerPage: true }
  const ownDraft = selectEditions(inOneForum, { ...organizerView, eventId: firstDraft.id })
  assert.equal(ownDraft.event?.id, firstDraft.id)
  assert.deepEqual(ownDraft.organizerEditions.map(event => event.id), [secondDraft.id, firstDraft.id])
  const otherDraftLink = selectEditions(inOneForum, { ...organizerView, eventId: otherDraft.id })
  assert.equal(otherDraftLink.requestedEdition, null)
  assert.equal(otherDraftLink.event?.id, secondDraft.id)
  assert.equal(selectEditions(data, { ...organizerView, eventId: otherDraft.id }).forum.id, data.forums[0].id)
  assert.equal(selectEditions(inOneForum, { ...organizerView, actorId: null, eventId: firstDraft.id }).event, null)
  const publicLink = selectEditions(data, { ...organizerView, eventId: confirmed.id })
  assert.equal(publicLink.forum.id, 'confirmed-forum')
  assert.equal(publicLink.event, null)
})

test('the edition clock wakes at the publication window, at opening, and after the concluding block', () => {
  const opening = Date.parse(instant('14:45'))
  const windowStart = opening - publicationWindow
  assert.equal(nextEditionBoundary([{ ...firstDraft, draft: firstRound() }], windowStart - 1), windowStart)
  assert.equal(nextEditionBoundary([confirmed], fixtureNow), opening)
  assert.equal(nextEditionBoundary([confirmed], Date.parse(instant('16:00'))), Date.parse(instant('16:15')))
  assert.equal(nextEditionBoundary([confirmed], Date.parse(instant('16:15'))), Infinity)
})
