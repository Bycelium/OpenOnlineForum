import { useId, useRef, useState } from 'react'
import type { Identity } from '../src/domain/identity.ts'
import { demoAccounts, type DemoAccountId } from './demo_accounts.ts'
import { forumClient } from './forum_client.ts'
import './demo_sign_in.css'

export function DemoSignIn({ onSignIn }: {
  onSignIn: (identity: Identity) => void
}) {
  const titleId = useId()
  const signingIn = useRef(false)
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState('')

  async function selectAccount(accountId: DemoAccountId) {
    if (signingIn.current) return
    signingIn.current = true
    setPending(true)
    setProblem('')
    try {
      onSignIn(await forumClient.signIn(accountId))
    } catch (error) {
      setProblem(error instanceof Error && error.message ? error.message : 'Sign-in failed. Try again.')
      signingIn.current = false
      setPending(false)
    }
  }

  return (
    <section aria-labelledby={titleId}>
      <p className="demo-accounts-title" id={titleId}>Demo accounts</p>
      <ul className="demo-account-list" role="list">
        {demoAccounts.map(({ id, name, identity }) => (
          <li key={id}>
            <button
              className="list-row-link demo-account"
              type="button"
              aria-label={`${name} @${identity.handle}`}
              aria-disabled={pending}
              onClick={() => selectAccount(id)}
            >
              <span className="demo-account-name">{name}</span>
              <span className="demo-account-handle">@{identity.handle}</span>
            </button>
          </li>
        ))}
      </ul>
      {pending && <p className="demo-sign-in-status" role="status">Signing in…</p>}
      {problem && <p className="form-problem demo-sign-in-status" role="alert">{problem}</p>}
    </section>
  )
}
