import { useEffect, useId, useRef, useState } from 'react'
import './share_proposal_link.css'

export function ShareProposalLink({ href }: { href: string }) {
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
        className="button proposal-icon-button"
        aria-label="Share"
        title="Share"
        aria-expanded={open}
        aria-controls={popoverId}
        ref={trigger}
        onClick={toggleShare}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 15V3m-4 4 4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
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
            <span>Public proposal link</span>
            <input readOnly value={href} ref={fallback} aria-describedby={`${popoverId}-instruction`} />
            <span className="form-hint" id={`${popoverId}-instruction`}>The link could not be copied automatically. Copy it from this field.</span>
          </label>
        )}
      </div>
    </div>
  )
}
