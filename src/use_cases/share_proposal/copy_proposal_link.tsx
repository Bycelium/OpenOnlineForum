import { useEffect, useRef, useState } from 'react'
import './copy_proposal_link.css'

export function CopyProposalLink({ href }: { href: string }) {
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle')
  const fallback = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (state === 'manual') {
      fallback.current?.focus()
      fallback.current?.select()
    }
  }, [state])

  async function copy() {
    try {
      await navigator.clipboard.writeText(href)
      setState('copied')
    } catch {
      if (state === 'manual') {
        fallback.current?.focus()
        fallback.current?.select()
      }
      setState('manual')
    }
  }

  return (
    <div className="copy-link">
      <div className="copy-link-action">
        {state === 'copied' && <span className="copy-link-status" role="status">Link copied</span>}
        <button type="button" className="button button-primary" onClick={copy}>
          <span className="copy-icon" aria-hidden="true" />
          Copy link
        </button>
      </div>
      {state === 'manual' && (
        <label className="form-field copy-fallback">
          <span>Public proposal link</span>
          <input readOnly value={href} ref={fallback} aria-describedby="copy-link-instruction" />
          <span className="form-hint" id="copy-link-instruction">The link could not be copied automatically. Copy it from this field.</span>
        </label>
      )}
    </div>
  )
}
