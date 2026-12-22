import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ParticipantApi } from '../../app/participant_app.tsx'
import type { Account } from '../../domain/account.ts'
import type { SessionInterest } from '../../ports/queries/interest_queries.ts'

interface InterestsState {
  values?: ReadonlyMap<string, SessionInterest>
  failed?: boolean
  changes: ReadonlyMap<string, true | string>
}

const emptyInterests: InterestsState = { changes: new Map() }

export function useForumInterests(api: ParticipantApi, forumId: string | undefined, account: Account | null | undefined) {
  const scope = useMemo(() => ({ forumId, account }), [forumId, account])
  const currentScope = useRef<typeof scope | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState({ scope, state: emptyInterests })
  const inFlight = useRef(new Set<string>())
  const state = result.scope === scope ? result.state : emptyInterests

  useLayoutEffect(() => {
    currentScope.current = scope
    inFlight.current = new Set()
    return () => { currentScope.current = null }
  }, [scope])

  useEffect(() => {
    if (!forumId || account === undefined) return
    let active = true
    api.interests(forumId).then(
      data => {
        if (!active) return
        setResult({ scope, state: { changes: new Map(), values: new Map(data.map(interest => [interest.sessionId, interest])) } })
      },
      () => { if (active) setResult({ scope, state: { changes: new Map(), failed: true } }) },
    )
    return () => { active = false }
  }, [account, api, attempt, forumId, scope])

  function retry() {
    setResult({ scope, state: emptyInterests })
    setAttempt(current => current + 1)
  }

  const change = useCallback(async (id: string, interested: boolean, intent?: string) => {
    if (!forumId || !account || !state.values || inFlight.current.has(id)) return
    const pending = inFlight.current
    pending.add(id)
    setResult(current => ({
      scope,
      state: { ...current.state, changes: new Map(current.state.changes).set(id, true) },
    }))
    try {
      const value = await api.setInterest(forumId, id, interested, account.did, intent)
      if (currentScope.current !== scope) return
      setResult(current => {
        const changes = new Map(current.state.changes)
        changes.delete(id)
        return { scope, state: { values: new Map(current.state.values).set(id, value), changes } }
      })
      return value
    } catch (error) {
      if (currentScope.current !== scope) return
      const message = error instanceof Error && error.message ? error.message : 'Interest could not be saved. Try again.'
      setResult(current => ({
        scope,
        state: { ...current.state, changes: new Map(current.state.changes).set(id, message) },
      }))
    } finally {
      pending.delete(id)
    }
  }, [account, api, forumId, scope, state.values])

  return { ...state, retry, change }
}
