import { useId } from 'react'
import './interest_action.css'

const publicInterestNotice = 'Your interest is public on ATproto'

function HandIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path
        d="M7.9 15.55 6.15 5.77a1.11 1.11 0 0 1 2.18-.42l1.08 5.21c.12.57.78.51.8-.08
          l.22-7.77a1.13 1.13 0 0 1 2.26.03l.07 7.34c.01.58.75.63.84.06l1.02-6.56a1.1 1.1 0 0 1 2.18.28l-.62 7.1
          c-.05.54.63.71.85.22l1.6-3.95a1.08 1.08 0 0 1 2.04.72l-1.23 5.14-.39 3.56
          c-.38 3.5-2.22 5.53-5.38 5.53h-1.31c-2.04 0-3.4-.8-4.86-2.37l-4.2-4.63a1.38 1.38 0 0 1 1.95-1.95L7.9 15.55Z"
        fill={filled ? 'currentColor' : 'none'}
        strokeWidth={filled ? '1' : '1.35'}
      />
      <path d="M7.9 15.55c1.55-.12 2.9.6 3.55 2" stroke={filled ? 'white' : undefined} strokeWidth="1.15" />
    </svg>
  )
}

export function InterestAction({ count, selected, pending, onToggle }: {
  count: number
  selected: boolean
  pending: boolean
  onToggle?: () => void
}) {
  const noticeId = useId()
  const label = selected ? "I'm not interested anymore" : "I'm interested"
  return (
    <div className="interest-action">
      {onToggle ? (
        <span className="interest-trigger">
          <button
            className="button session-icon-button"
            type="button"
            aria-label={label}
            aria-describedby={noticeId}
            aria-disabled={pending}
            onClick={() => { if (!pending) onToggle() }}
          >
            <HandIcon filled={selected} />
          </button>
          <span id={noticeId} hidden>{publicInterestNotice}</span>
          <span className="interest-tooltip" role="tooltip">{label}</span>
        </span>
      ) : (
        <span className="interest-symbol"><HandIcon filled={selected} /></span>
      )}
      <span className="interest-count" role="img" aria-label={`${count} interested`}>{count}</span>
    </div>
  )
}

export function PublicInterestNotice() {
  return (
    <p className="interest-notice">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <ellipse cx="12" cy="12" rx="4" ry="9" />
        <path d="M3 12h18" />
      </svg>
      {publicInterestNotice}
    </p>
  )
}
