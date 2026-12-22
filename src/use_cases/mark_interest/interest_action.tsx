import './interest_action.css'

function HandIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M8 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-5a1.5 1.5 0 0 1 3 0v6-3a1.5 1.5 0 0 1 3 0v6a6 6 0 0 1-6 6h-1.4a5.5 5.5 0 0 1-4.6-2.5l-3.7-5.6a1.5 1.5 0 0 1 2.4-1.8L8 13Z" />
    </svg>
  )
}

export function InterestCount({ count, showIcon, selected }: { count: number; showIcon?: boolean; selected?: boolean }) {
  return (
    <span className="interest-count" data-selected={selected || undefined} role="img" aria-label={`${count} interested`}>
      {showIcon && <HandIcon filled={selected} />}
      {count}
    </span>
  )
}

export function InterestAction({ count, selected, pending, onToggle, noticeId }: {
  count: number
  selected: boolean
  pending: boolean
  onToggle?: () => void
  noticeId: string
}) {
  const label = selected ? 'Remove interest' : 'Mark interest'
  return (
    <div className="interest-action">
      {onToggle && (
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
          <span className="interest-tooltip" role="tooltip">{label}</span>
        </span>
      )}
      <InterestCount count={count} showIcon={!onToggle} selected={selected} />
    </div>
  )
}

export function PublicInterestNotice({ id }: { id?: string }) {
  return (
    <p className="interest-notice" id={id}>
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <ellipse cx="12" cy="12" rx="4" ry="9" />
        <path d="M3 12h18" />
      </svg>
      Your interest is public on ATproto
    </p>
  )
}
