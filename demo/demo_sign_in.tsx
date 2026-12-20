import { useEffect, useId, useRef, useState } from 'react'
import type { Account } from '../src/domain/account.ts'
import { AtprotoSignIn } from '../src/use_cases/sign_in_with_atproto/atproto_sign_in.tsx'
import { demoAccounts, type DemoAccountId } from './demo_accounts.ts'
import { forumClient } from './forum_client.ts'
import './demo_sign_in.css'

export function DemoSignIn({ onSignIn, returnTo, standalone }: {
  onSignIn: (account: Account) => void
  returnTo: string
  standalone: boolean
}) {
  const titleId = useId()
  const active = useRef<'atproto' | 'demo' | null>(null)
  const [pending, setPending] = useState<'atproto' | 'demo' | null>(null)
  const [problem, setProblem] = useState('')

  function acquire(method: 'atproto' | 'demo') {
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

  async function selectAccount(accountId: DemoAccountId) {
    if (!acquire('demo')) return
    try {
      onSignIn(await forumClient.signIn(accountId))
    } catch (error) {
      setProblem(error instanceof Error && error.message ? error.message : 'Sign-in failed. Try again.')
      release()
    }
  }

  async function startAtproto(handle: string) {
    if (!acquire('atproto')) return
    try {
      const { authorizationUrl } = await forumClient.startAtprotoSignIn(handle, returnTo)
      window.location.assign(authorizationUrl)
    } catch (error) {
      release()
      throw error
    }
  }

  return (
    <div className="demo-sign-in">
      {standalone && <h1 className="demo-sign-in-title">Sign in</h1>}
      <AtprotoSignIn
        start={startAtproto}
        disabled={pending !== null}
        redirecting={pending === 'atproto'}
      />
      <section className="demo-accounts" aria-labelledby={titleId}>
        <p className="demo-accounts-title" id={titleId}>Demo accounts</p>
        <ul className="demo-account-list" role="list">
        {demoAccounts.map(({ id, name, account }) => (
          <li key={id}>
            <button
              className="list-row-link demo-account"
              type="button"
              aria-label={`${name} @${account.handle}`}
              aria-disabled={pending !== null}
              onClick={() => selectAccount(id)}
            >
              <span className="demo-account-name">{name}</span>
              <span className="demo-account-handle">@{account.handle}</span>
            </button>
          </li>
        ))}
        </ul>
        {pending === 'demo' && <p className="demo-sign-in-status" role="status">Signing in…</p>}
        {problem && <p className="form-problem demo-sign-in-status" role="alert">{problem}</p>}
      </section>
    </div>
  )
}
