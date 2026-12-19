import type { Identity } from '../src/domain/identity.ts'
import { SubmitForm } from '../src/components/submit_form.tsx'
import { forumClient } from './forum_client.ts'
import './sign_in_as_alice.css'

export function SignInAsAlice({ onSignIn, inForum }: {
  onSignIn: (identity: Identity) => void
  inForum: boolean
}) {
  return (
    <section className="sign-in-panel" aria-labelledby="sign-in-title">
      <div>
        <h2 id="sign-in-title">{inForum ? 'Sign in to publish a proposal' : 'Sign in to get started'}</h2>
        <p>This local demo simulates ATproto sign-in with Alice’s account.</p>
      </div>
      <SubmitForm
        action="Sign in as Alice"
        pendingAction="Signing in…"
        failure="Sign-in failed. Try again."
        submit={async () => onSignIn(await forumClient.signIn())}
      />
    </section>
  )
}
