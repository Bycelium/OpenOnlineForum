import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { AvailabilityCommand } from '../share_availability/model.ts'
import type { Command, ForumData } from './data.ts'
import type { BookingExpectation, ForumRepository, IdentityProvider } from './forum_repository.ts'
import { nextEditionBoundary, selectEditions } from './select_editions.ts'
import type { ForumEvent } from '../view_programme/model.ts'

interface ForumServices {
  conferences: ForumRepository
  identity: IdentityProvider
  initialData: ForumData
  defaultForumId?: string
}

export const ForumContext = createContext<ForumServices | null>(null)

function describe(error: unknown) {
  return error instanceof Error ? error.message : 'The change could not be saved.'
}

function enqueue<T>(queue: { current: Promise<void> }, operation: () => Promise<T>) {
  const result = queue.current.then(operation)
  queue.current = result.then(() => undefined, () => undefined)
  return result
}

function useEditionClock(editions: ForumEvent[]) {
  const [now, setNow] = useState(Date.now)
  const nextBoundary = nextEditionBoundary(editions, now)
  useEffect(() => {
    const refresh = () => setNow(Date.now())
    const timer = Number.isFinite(nextBoundary) ? window.setTimeout(refresh, Math.min(Math.max(0, nextBoundary - Date.now()), 2_147_483_647)) : null
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      if (timer !== null) window.clearTimeout(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [nextBoundary, now])
  return now
}

export function useForum(eventId: string | null, forumId: string | null = null, organizerPage = false) {
  const services = useContext(ForumContext)
  if (!services) throw new Error('Forum services are missing.')
  const { conferences, identity, initialData, defaultForumId } = services
  const [data, setData] = useState(initialData)
  const [actorId, setActorId] = useState(() => identity.current())
  const [error, setError] = useState('')
  const operations = useRef<Promise<void>>(Promise.resolve())
  const actor = data.profiles.find(profile => profile.id === actorId) ?? null
  const now = useEditionClock(data.events)
  const selection = selectEditions(data, { actorId: actor?.id ?? null, eventId, forumId, defaultForumId, organizerPage, now })
  const { forum, event } = selection

  const loadLatest = useCallback(() => enqueue(operations, async () => {
    const next = await conferences.load()
    setData(next)
    return next
  }), [conferences])

  const refresh = useCallback(async () => {
    try {
      setActorId(identity.current())
      await loadLatest()
    } catch (cause) {
      setError(describe(cause))
    }
  }, [identity, loadLatest])

  useEffect(() => conferences.subscribe(() => void refresh()), [conferences, refresh])

  function selectActor(id: string | null) {
    try {
      identity.select(id)
      setActorId(id)
      setError('')
      return true
    } catch (cause) {
      setError(describe(cause))
      return false
    }
  }

  async function signInWith(resolveProfile: () => Promise<string>) {
    try {
      const id = await resolveProfile()
      const currentData = await loadLatest()
      if (!currentData.profiles.some(profile => profile.id === id)) throw new Error('The profile could not be opened.')
      return selectActor(id) ? id : null
    } catch (cause) {
      setError(describe(cause))
      return null
    }
  }

  async function save(command: Command, editionId: string | null, booking?: BookingExpectation, expectedActor = actor?.id ?? null) {
    try {
      const result = await enqueue(operations, async () => {
        const updated = await conferences.execute({ actorId: expectedActor, editionId, command, booking })
        setData(updated.data)
        return updated
      })
      setError('')
      return { ...result, actorId: expectedActor }
    } catch (cause) {
      setError(describe(cause))
      return null
    }
  }

  async function dispatch(command: Command, editionId = event?.id ?? null, booking?: BookingExpectation, expectedActor?: string) {
    return Boolean(await save(command, editionId, booking, expectedActor ?? booking?.actorId))
  }

  async function setInterest(command: Extract<Command, { type: 'forum-interest' }>, expectedActor: string) {
    return save(command, null, undefined, expectedActor)
  }

  async function saveProposal(command: Extract<Command, { type: 'forum-submit' | 'offer-rerun' }>) {
    return save(command, null)
  }

  async function editAvailability(command: AvailabilityCommand, actorId: string) {
    const result = await save(command, null, undefined, actorId)
    return result ? { undo: result.undo } : null
  }

  async function postEditionComment(editionId: string, actorId: string, text: string) {
    return dispatch({ type: 'edition-comment', text }, editionId, undefined, actorId)
  }

  async function planEdition(actorId: string) {
    const gathering = data.events.find(edition => forum.editionIds.includes(edition.id) &&
      edition.phase === 'gathering' && !edition.planningStart && edition.organizerIds.includes(actorId))
    if (gathering) return gathering.id
    const id = crypto.randomUUID()
    return await save({ type: 'create-edition', forumId: forum.id, id }, null, undefined, actorId) ? id : null
  }

  async function createForum(title: string, description: string) {
    const id = crypto.randomUUID()
    return await save({ type: 'create-forum', id, title, description }, null) ? id : null
  }

  return {
    ...selection, data, actor, now, dispatch, saveProposal, setInterest, editAvailability, postEditionComment, signInWith, planEdition, createForum, refresh,
    signIn: (id: string) => selectActor(id), signOut: () => selectActor(null),
    error, clearError: () => setError(''),
  }
}
