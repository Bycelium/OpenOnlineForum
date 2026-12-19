import { useEffect, useId, useRef, useState } from 'react'
import './account_menu.css'

export interface AccountMenuProps {
  handle: string
  signOut: () => Promise<void>
}

export function AccountMenu({ handle, signOut, afterSignOut }: AccountMenuProps & { afterSignOut: () => void }) {
  const panelId = useId()
  const menu = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const signOutButton = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState('')
  const accountName = `@${handle}`

  useEffect(() => {
    if (!open) return
    signOutButton.current?.focus({ preventScroll: true })

    function dismissOutside(event: MouseEvent) {
      const element = menu.current
      if (!element || !(event.target instanceof Node) || element.contains(event.target)) return

      setOpen(false)
      if (document.activeElement === document.body || element.contains(document.activeElement)) {
        trigger.current?.focus({ preventScroll: true })
      }
    }

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      event.preventDefault()
      setOpen(false)
      trigger.current?.focus({ preventScroll: true })
    }

    document.addEventListener('click', dismissOutside)
    document.addEventListener('keydown', dismissOnEscape)
    return () => {
      document.removeEventListener('click', dismissOutside)
      document.removeEventListener('keydown', dismissOnEscape)
    }
  }, [open])

  async function endSession() {
    if (pending) return
    setPending(true)
    setProblem('')
    try {
      await signOut()
      const focused = document.activeElement
      if (focused === document.body || menu.current?.contains(focused)) afterSignOut()
    } catch (error) {
      setProblem(error instanceof Error && error.message ? error.message : 'The session could not be ended. Try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <div className="account-menu" ref={menu}>
      <button
        className="button account-menu-trigger"
        type="button"
        aria-label={`Profile for ${accountName}`}
        aria-expanded={open}
        aria-controls={panelId}
        ref={trigger}
        onClick={() => setOpen(current => !current)}
      >
        <span className="account-menu-handle">{accountName}</span>
        <svg className="account-menu-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="7.5" r="3.5" />
          <path d="M4.5 20v-1a4.5 4.5 0 0 1 4.5-4.5h6a4.5 4.5 0 0 1 4.5 4.5v1z" />
        </svg>
      </button>
      <div className="account-menu-panel" id={panelId} hidden={!open}>
        <p className="account-menu-identity">Signed in as <strong>{accountName}</strong></p>
        <button
          className="button account-menu-sign-out"
          type="button"
          aria-disabled={pending}
          ref={signOutButton}
          onClick={endSession}
        >
          {pending ? 'Signing out…' : 'Sign out'}
        </button>
        {problem && <p className="form-problem" role="alert">{problem}</p>}
      </div>
    </div>
  )
}
