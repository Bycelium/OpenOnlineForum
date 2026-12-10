import { createContext, useContext, useEffect, useState } from 'react'
import { applyForumCommand } from '../core/actions.ts'
import type { Command, Profile } from '../core/model.ts'
import type { ConferenceRepository, IdentityProvider } from '../data/repository.ts'

interface ForumServices {
  conferences: ConferenceRepository
  identity: IdentityProvider
}

export const ForumContext = createContext<ForumServices | null>(null)

function describe(error: unknown) {
  return error instanceof Error ? error.message : 'The change could not be saved.'
}

export function useForum(eventId: string | null, forumId: string | null = null) {
  const services = useContext(ForumContext)
  if (!services) throw new Error('Forum services are missing.')
  const { conferences, identity } = services
  const [data, setData] = useState(() => conferences.read())
  const [actorId, setActorId] = useState(() => identity.current())
  const [error, setError] = useState('')
  const requestedEvent = data.events.find(item => item.id === eventId)
  const forum = data.forums.find(item => requestedEvent && item.editionIds.includes(requestedEvent.id)) ??
    data.forums.find(item => item.id === forumId) ?? data.forums[0]
  const event = requestedEvent ?? data.events.find(item => item.id === forum.editionIds.at(-1)) ?? null
  const actor = data.profiles.find(profile => profile.id === actorId) ?? null

  useEffect(() => {
    function refresh() {
      try {
        setData(conferences.read())
        setActorId(identity.current())
      } catch (cause) {
        setError(describe(cause))
      }
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [conferences, identity])

  function selectActor(id: string | null) {
    try {
      identity.select(id)
      setActorId(id)
      setError('')
    } catch (cause) {
      setError(describe(cause))
    }
  }

  async function createProfile(nameInput: string, handleInput: string) {
    const name = nameInput.trim()
    const handle = handleInput.trim().replace(/^@/, '').toLowerCase()
    try {
      const labels = handle.split('.')
      if (!name) throw new Error('Enter your display name.')
      if (handle.length > 253 || labels.length < 2 || !/^[a-z]/.test(labels.at(-1)!) ||
        !labels.every(label => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))) {
        throw new Error('Enter an ATproto handle such as mira.example.org.')
      }
      const profile: Profile = { id: crypto.randomUUID(), name, handle }
      setData(await conferences.update(current => {
        if (current.profiles.some(person => person.handle.toLowerCase() === handle)) {
          throw new Error('This handle already has a local profile. Select it from the profile list.')
        }
        return { ...current, profiles: [...current.profiles, profile] }
      }))
      identity.select(profile.id)
      setActorId(profile.id)
      setError('')
      return true
    } catch (cause) {
      setError(describe(cause))
      return false
    }
  }

  async function dispatch(command: Command, editionId = event?.id ?? null) {
    try {
      const updated = await conferences.update(current => applyForumCommand(current, editionId, actor?.id ?? null, command))
      setData(updated)
      setError('')
      return true
    } catch (cause) {
      setError(describe(cause))
      return false
    }
  }

  async function createEdition(title: string) {
    const id = crypto.randomUUID()
    return await dispatch({ type: 'create-edition', forumId: forum.id, id, title }) ? id : null
  }

  return {
    forum, forums: data.forums, event, events: data.events, profiles: data.profiles, availability: data.availability,
    actor, dispatch, createProfile, createEdition,
    signIn: (id: string) => selectActor(id), signOut: () => selectActor(null),
    error, clearError: () => setError(''),
  }
}
