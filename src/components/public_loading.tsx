import { useEffect, useState } from 'react'
import './forum_banner.css'
import './public_loading.css'

export function useDelayedLoading(loading: boolean, attempt?: unknown) {
  const [elapsed, setElapsed] = useState<{ attempt: unknown } | null>(null)

  useEffect(() => {
    if (!loading) {
      setElapsed(null)
      return
    }

    const timer = window.setTimeout(() => setElapsed({ attempt }), 200)
    return () => window.clearTimeout(timer)
  }, [loading, attempt])

  return loading && elapsed !== null && Object.is(elapsed.attempt, attempt)
}

export function PendingForumBanner({ showSkeleton }: { showSkeleton: boolean }) {
  return (
    <div className="forum-banner" aria-hidden="true">
      <div className="shell forum-banner-inner">
        <div className="pending-forum-banner">
          {showSkeleton && (
            <div className="loading-skeleton" aria-hidden="true">
              <span className="skeleton-bar" />
              <span className="skeleton-bar" />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export function ForumDirectorySkeleton() {
  return (
    <ul className="forum-directory-list loading-skeleton" aria-hidden="true">
      {[1, 2, 3].map(row => (
        <li key={row}>
          <div className="forum-directory-row directory-skeleton-row">
            <div>
              <span className="skeleton-bar" />
              <span className="skeleton-bar" />
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}

export function ForumSessionsSkeleton() {
  return (
    <ul className="session-list loading-skeleton" aria-hidden="true">
      {[1, 2, 3].map(row => (
        <li key={row}>
          <div className="session-summary session-skeleton-row">
            <span className="skeleton-bar" />
            <div className="session-summary-meta">
              <span className="skeleton-bar" />
              <span className="skeleton-bar" />
              <span className="skeleton-bar" />
            </div>
          </div>
        </li>
      ))}
    </ul>
  )
}
