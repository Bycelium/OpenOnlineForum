import { useId } from 'react'
import { forumClient } from '../client/forum_client.ts'
import { searchProfiles } from '../client/profile_search.ts'
import type { BookmarkSignIn } from '../src/app/bookmark_sign_in.ts'
import type { Account } from '../src/domain/account.ts'
import { SignInPanel } from '../src/use_cases/sign_in_with_atproto/sign_in_panel.tsx'
import { demoAccounts } from './demo_accounts.ts'
import { signInWithDemoAccount } from './forum_client.ts'
import './demo_sign_in.css'

export function DemoSignIn({ onSignIn, returnTo, standalone, bookmark }: {
  onSignIn: (account: Account, intent?: string) => void
  returnTo: string
  standalone: boolean
  bookmark?: BookmarkSignIn
}) {
  const titleId = useId()

  return (
    <SignInPanel
      standalone={standalone}
      showInterestNotice={!!bookmark}
      start={handle => forumClient.startAtprotoSignIn(handle, returnTo, bookmark)}
      searchProfiles={searchProfiles}
      renderAccountChoices={({ disabled, signingIn, problem, select }) => (
        <section className="demo-accounts" aria-labelledby={titleId}>
          <p className="demo-accounts-title" id={titleId}>Demo accounts</p>
          <ul className="demo-account-list" role="list">
            {demoAccounts.map(({ id, name, account }) => (
              <li key={id}>
                <button
                  className="list-row-link demo-account"
                  type="button"
                  aria-label={`${name} @${account.handle}`}
                  aria-disabled={disabled}
                  onClick={() => select(async () => {
                    const { account, intent } = await signInWithDemoAccount(id, returnTo, bookmark)
                    onSignIn(account, intent)
                  })}
                >
                  <span className="demo-account-name">{name}</span>
                  <span className="demo-account-handle">@{account.handle}</span>
                </button>
              </li>
            ))}
          </ul>
          {signingIn && <p className="demo-sign-in-status" role="status">Signing in…</p>}
          {problem && <p className="form-problem demo-sign-in-status" role="alert">{problem}</p>}
        </section>
      )}
    />
  )
}
