import { useEffect, useId, useRef, useState } from 'react'
import './share_session_link.css'

export function ShareSessionLink({ href }: { href: string }) {
  const popoverId = useId()
  const [open, setOpen] = useState(false)
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle')
  const disclosure = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const copyAction = useRef<HTMLButtonElement>(null)
  const fallback = useRef<HTMLInputElement>(null)
  const copyAttempt = useRef(0)

  useEffect(() => {
    if (!open) return
    copyAction.current?.focus()

    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !disclosure.current?.contains(event.target)) setOpen(false)
    }

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }

    document.addEventListener('pointerdown', dismissOutside)
    document.addEventListener('keydown', dismissOnEscape)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside)
      document.removeEventListener('keydown', dismissOnEscape)
    }
  }, [open])

  useEffect(() => {
    if (state === 'manual') {
      fallback.current?.focus()
      fallback.current?.select()
    }
  }, [state])

  async function copy() {
    const attempt = ++copyAttempt.current
    try {
      await navigator.clipboard.writeText(href)
      if (attempt === copyAttempt.current) setState('copied')
    } catch {
      if (attempt !== copyAttempt.current) return
      if (state === 'manual') {
        fallback.current?.focus()
        fallback.current?.select()
      }
      setState('manual')
    }
  }

  function toggleShare() {
    if (!open) {
      copyAttempt.current += 1
      setState('idle')
    }
    setOpen(!open)
  }

  return (
    <div className="share-link" ref={disclosure}>
      <button
        type="button"
        className="button session-icon-button"
        data-session-control
        aria-label="Share"
        title="Share"
        aria-expanded={open}
        aria-controls={popoverId}
        ref={trigger}
        onClick={toggleShare}
      >
        <svg viewBox="0 0 24 24" width="28" height="28" fill="currentColor" aria-hidden="true">
          <path d="M2 19.4C1.45 12.55 5.9 7.85 11.95 7.85V5.3c0-.55.5-.85.95-.55l8.75 5.35
            c.45.28.45.87 0 1.15l-8.75 5.33c-.45.3-.95 0-.95-.53V13.4C6.8 13.35 3.55 14.2 2 19.4Z" />
        </svg>
      </button>
      <div className="share-link-popover" id={popoverId} hidden={!open}>
        <button type="button" className="button copy-link-button" onClick={copy} ref={copyAction}>
          <span className="copy-icon" aria-hidden="true" />
          Copy link
        </button>
        <span className="copy-link-status" role="status">{state === 'copied' ? 'Link copied' : ''}</span>
        {state === 'manual' && (
          <label className="form-field copy-fallback">
            <span>Public session link</span>
            <input readOnly value={href} ref={fallback} aria-describedby={`${popoverId}-instruction`} />
            <span className="form-hint" id={`${popoverId}-instruction`}>The link could not be copied automatically. Copy it from this field.</span>
          </label>
        )}
      </div>
    </div>
  )
}
