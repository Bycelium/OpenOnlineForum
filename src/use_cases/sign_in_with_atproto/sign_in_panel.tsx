import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { SearchProfiles } from '../../ports/queries/profile_search.ts'
import { AtprotoSignIn } from './atproto_sign_in.tsx'
import './sign_in_panel.css'

interface AccountChoiceState {
  disabled: boolean
  signingIn: boolean
  problem: string
  select: (signIn: () => Promise<void>) => Promise<void>
}

type Method = 'atproto' | 'account'

export function SignInPanel({ start, searchProfiles, standalone, renderAccountChoices }: {
  start: (handle: string) => Promise<{ authorizationUrl: string }>
  searchProfiles: SearchProfiles
  standalone: boolean
  renderAccountChoices?: (state: AccountChoiceState) => ReactNode
}) {
  const active = useRef<Method | null>(null)
  const [pending, setPending] = useState<Method | null>(null)
  const [problem, setProblem] = useState('')

  function acquire(method: Method) {
    if (active.current) return false
    active.current = method
    setPending(method)
    setProblem('')
    return true
  }

  function release() {
    active.current = null
    setPending(null)
  }

  useEffect(() => {
    function restore(event: PageTransitionEvent) {
      if (event.persisted) release()
    }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])

  async function select(signIn: () => Promise<void>) {
    if (!acquire('account')) return
    try {
      await signIn()
    } catch (error) {
      setProblem(error instanceof Error && error.message ? error.message : 'Sign-in failed. Try again.')
      release()
    }
  }

  async function startAtproto(handle: string) {
    if (!acquire('atproto')) return
    try {
      const { authorizationUrl } = await start(handle)
      window.location.assign(authorizationUrl)
    } catch (error) {
      release()
      throw error
    }
  }

  return (
    <div
      className="sign-in-panel"
      onPointerDown={event => {
        const focused = document.activeElement
        if (event.button !== 0 || !event.currentTarget.contains(focused)) return
        if (!focused?.matches('[role="combobox"][aria-expanded="true"]')) return
        if (event.target instanceof Element && event.target.closest('button, [role="option"]')) {
          // Keep the choices and buttons in place until the pending click is delivered.
          event.preventDefault()
        }
      }}
    >
      {standalone && <h1 className="sign-in-panel-title">Sign in</h1>}
      <AtprotoSignIn
        start={startAtproto}
        searchProfiles={searchProfiles}
        disabled={pending !== null}
        redirecting={pending === 'atproto'}
      />
      {renderAccountChoices?.({ disabled: pending !== null, signingIn: pending === 'account', problem, select })}
    </div>
  )
}
