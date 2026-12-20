import { useId, useState, type FormEvent } from 'react'
import './atproto_sign_in.css'

export function AtprotoSignIn({ start, disabled, redirecting }: {
  start: (handle: string) => Promise<void>
  disabled: boolean
  redirecting: boolean
}) {
  const errorId = useId()
  const [handle, setHandle] = useState('')
  const [problem, setProblem] = useState(() =>
    new URLSearchParams(window.location.search).get('signInError') === '1'
      ? 'Sign-in could not be completed. Try again.'
      : '',
  )

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (disabled) return
    if (!handle.trim()) {
      setProblem('Enter your ATProto handle.')
      return
    }
    setProblem('')
    try {
      await start(handle.trim())
    } catch {
      setProblem('Sign-in could not be started. Check your handle and try again.')
    }
  }

  return (
    <form className="forum-form" onSubmit={submit} noValidate>
      <label className="form-field">
        ATProto handle
        <span className="handle-input">
          <input
            name="handle"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="yourname.aster.id"
            value={handle}
            onChange={event => setHandle(event.target.value)}
            aria-describedby={problem ? errorId : undefined}
            readOnly={disabled}
            required
          />
          <span className="handle-example" aria-hidden="true">
            <span className="handle-example-track">
              <span>yourname.aster.id</span>
              <span>yourname.bsky.social</span>
              <span>yourname.eurosky.social</span>
              <span>yourname.aster.id</span>
            </span>
          </span>
        </span>
      </label>
      {problem && <p className="form-problem" id={errorId} role="alert">{problem}</p>}
      <div className="form-actions">
        <button className="button button-primary" type="submit" aria-disabled={disabled}>
          {redirecting ? 'Signing in…' : 'Sign in with ATProto'}
        </button>
      </div>
    </form>
  )
}
