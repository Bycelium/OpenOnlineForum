import { createContext, useContext, useEffect, useState } from 'react'
import { applyCommand } from '../core/actions.ts'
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

export function useForum() {
  const services = useContext(ForumContext)
  if (!services) throw new Error('Forum services are missing.')
  const { conferences, identity } = services
  const [data, setData] = useState(() => conferences.read())
  const [actorId, setActorId] = useState(() => identity.current())
  const [eventId, setEventId] = useState(() => new URL(location.href).searchParams.get('event'))
  const [error, setError] = useState('')
  const event = data.events.find(item => item.id === eventId) ?? data.events[0]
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

  function selectEvent(id: string) {
    if (!data.events.some(item => item.id === id)) return
    const url = new URL(location.href)
    url.searchParams.set('event', id)
    history.replaceState(null, '', url)
    setError('')
    setEventId(id)
  }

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

  async function dispatch(command: Command) {
    try {
      const updated = await conferences.update(current => {
        const selected = current.events.find(item => item.id === event.id)
        if (!selected) throw new Error('This event is unavailable.')
        const next = applyCommand(selected, actor?.id ?? null, command)
        return { ...current, events: current.events.map(item => item.id === next.id ? next : item) }
      })
      setData(updated)
      setError('')
      return true
    } catch (cause) {
      setError(describe(cause))
      return false
    }
  }

  return {
    event, events: data.events, profiles: data.profiles, actor, dispatch, createProfile, selectEvent,
    signIn: (id: string) => selectActor(id), signOut: () => selectActor(null),
    error, clearError: () => setError(''),
  }
}
