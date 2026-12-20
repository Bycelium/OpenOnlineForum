import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { parseSessionPath } from '../../app/paths.ts'
import { AddListRow } from '../../components/add_list_row.tsx'
import type { TalkInput } from '../../domain/talk.ts'
import type { ForumView } from '../../ports/queries/forum_queries.ts'
import type { SessionDetails, SessionSummary } from '../../ports/queries/session_queries.ts'
import { EditTalkForm } from '../edit_talk/edit_talk_form.tsx'
import { ShareSessionLink } from '../share_session/share_session_link.tsx'
import './read_session_page.css'

type LinkedSession = SessionSummary & { href: string }

interface AuthorEditor {
  did: string
  save: (session: SessionDetails, input: TalkInput) => Promise<SessionDetails>
}

interface ReadSessionPageProps {
  forum: ForumView
  sessions: readonly LinkedSession[]
  initialSessionSlug?: string
  loadSession: (sessionId: string) => Promise<SessionDetails>
  authorEditor?: AuthorEditor
  addSessionHref: string
  forumHref: string
  forumHeader: ReactNode
  onSessionPathChange: (pathname: string) => void
}

type SessionLoadState = { state: 'loading' | 'failed' } | { state: 'ready'; session: SessionDetails }

const publicationDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
})

function PublicationDate({ publishedAt }: { publishedAt: string }) {
  return <time className="session-date" dateTime={publishedAt}>{publicationDate.format(new Date(publishedAt))}</time>
}

function TalkLabel() {
  return <span className="session-format">Talk</span>
}

function CollapsedSession({ summary, open }: {
  summary: LinkedSession
  open: (event: MouseEvent<HTMLAnchorElement>, sessionSlug: string) => void
}) {
  const id = `session-summary-${summary.id}`
  const titleId = `${id}-title`
  const metadataId = `${id}-metadata`

  return (
    <a
      className="list-row-link session-summary"
      id={id}
      href={summary.href}
      aria-labelledby={titleId}
      aria-describedby={metadataId}
      onClick={event => open(event, summary.slug)}
    >
      <span className="session-summary-title" id={titleId}>{summary.title}</span>
      <span className="session-summary-meta" id={metadataId}>
        <TalkLabel />
        <span className="session-summary-author">@{summary.author.handle}</span>
        <PublicationDate publishedAt={summary.publishedAt} />
      </span>
    </a>
  )
}

function ExpandedSession({ summary, loadSession, authorEditor, updateSummary, forumHref, collapse }: {
  summary: LinkedSession
  loadSession: ReadSessionPageProps['loadSession']
  authorEditor?: AuthorEditor
  updateSummary: (session: SessionDetails) => void
  forumHref: string
  collapse: (event: MouseEvent<HTMLAnchorElement>) => void
}) {
  const post = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  const focusAfterEditing = useRef<'heading' | 'edit' | null>(null)
  const openingScroll = useRef<number | null>(null)
  const [details, setDetails] = useState<SessionLoadState>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    let active = true
    loadSession(summary.id).then(
      session => {
        if (!active) return
        setDetails({ state: 'ready', session })
        updateSummary(session)
      },
      () => { if (active) setDetails({ state: 'failed' }) },
    )
    return () => { active = false }
  }, [summary.id, loadSession, attempt, updateSummary])

  useLayoutEffect(() => {
    const article = post.current
    if (!article) return

    const { top, bottom } = article.getBoundingClientRect()
    if (top < 0 || bottom > window.innerHeight) article.scrollIntoView({ block: 'start' })
    heading.current?.focus({ preventScroll: true })
    openingScroll.current = window.scrollY

    function clearOpeningScroll() {
      if (openingScroll.current === window.scrollY) return
      openingScroll.current = null
      window.removeEventListener('scroll', clearOpeningScroll)
    }

    window.addEventListener('scroll', clearOpeningScroll, { passive: true })
    return () => window.removeEventListener('scroll', clearOpeningScroll)
  }, [])

  useLayoutEffect(() => {
    const article = post.current
    if (details.state === 'loading' || !article || openingScroll.current !== window.scrollY) return

    openingScroll.current = null
    if (article.getBoundingClientRect().bottom > window.innerHeight) article.scrollIntoView({ block: 'nearest' })
  }, [details.state])

  useLayoutEffect(() => {
    if (editing || !focusAfterEditing.current) return
    const target = focusAfterEditing.current === 'heading' ? heading : editButton
    focusAfterEditing.current = null
    target.current?.focus()
  }, [editing])

  function retry() {
    heading.current?.focus({ preventScroll: true })
    setDetails({ state: 'loading' })
    setAttempt(count => count + 1)
  }

  const published = details.state === 'ready' ? details.session : undefined
  const session = published ?? summary
  const editor = published && authorEditor?.did === published.author.did ? authorEditor : undefined
  const showEditor = published && editor && editing
  const byline = (
    <div className="session-byline">
      <TalkLabel />
      <div className="session-credit">
        <p>Published by <strong>@{session.author.handle}</strong></p>
        <PublicationDate publishedAt={session.publishedAt} />
        {published?.editedAt && <p>Edited <PublicationDate publishedAt={published.editedAt} /></p>}
      </div>
    </div>
  )

  return (
    <article
      className="session-post"
      aria-label={showEditor ? 'Edit session' : undefined}
      aria-labelledby={showEditor ? undefined : 'session-title'}
      ref={post}
    >
      {showEditor ? (
        <EditTalkForm
          initial={published}
          save={async input => {
            const updated = await editor.save(published, input)
            setDetails({ state: 'ready', session: updated })
            updateSummary(updated)
            focusAfterEditing.current = 'heading'
            setEditing(false)
          }}
          cancel={() => {
            focusAfterEditing.current = 'edit'
            setEditing(false)
          }}
        >
          {byline}
        </EditTalkForm>
      ) : (
        <>
          <header className="session-header">
            <h1 className="session-title" id="session-title" ref={heading} tabIndex={-1}>{session.title}</h1>
            <div className="session-actions">
              {editor && (
                <button
                  className="button session-icon-button session-edit-button"
                  type="button"
                  aria-label="Edit session"
                  title="Edit session"
                  ref={editButton}
                  onClick={() => setEditing(true)}
                >
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="m14.5 5.5 4 4M4 20l4.5-1 11-11a2.83 2.83 0 0 0-4-4l-11 11L4 20Z" />
                  </svg>
                </button>
              )}
              <ShareSessionLink href={new URL(summary.href, window.location.origin).href} />
              <a
                className="button session-icon-button"
                href={forumHref}
                aria-label="Collapse session"
                title="Collapse session"
                onClick={collapse}
              >
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="m6 15 6-6 6 6" />
                </svg>
              </a>
            </div>
            {byline}
          </header>
          {details.state === 'loading' && <p className="session-status" role="status">Opening the session…</p>}
          {details.state === 'failed' && (
            <div className="session-load-error">
              <p className="session-status" role="alert">This session could not be opened.</p>
              <button className="button button-primary" type="button" onClick={retry}>Try again</button>
            </div>
          )}
          {published && (
            <>
              <p className="session-abstract">{published.abstract}</p>
              <dl className="session-details">
                <div>
                  <dt>Estimated duration</dt>
                  <dd>{published.estimatedDurationMinutes} {published.estimatedDurationMinutes === 1 ? 'minute' : 'minutes'}</dd>
                </div>
                <div>
                  <dt>Presentation language</dt>
                  <dd>{published.presentationLanguage}</dd>
                </div>
              </dl>
            </>
          )}
        </>
      )}
    </article>
  )
}

export function ReadSessionPage({
  forum, sessions: initialSessions, initialSessionSlug, loadSession, authorEditor,
  addSessionHref, forumHref, forumHeader, onSessionPathChange,
}: ReadSessionPageProps) {
  const [openSlug, setOpenSlug] = useState(initialSessionSlug)
  const [sessions, setSessions] = useState(initialSessions)
  const [oldestFirst, setOldestFirst] = useState(false)
  const collapseTarget = useRef<{ sessionId: string; top: number } | null>(null)
  const openSession = sessions.find(session => session.slug === openSlug)
  const unavailable = openSlug !== undefined && openSession === undefined
  const pageTitle = openSession?.title ?? (unavailable ? 'Session unavailable' : forum.name)
  const ListHeading = openSlug ? 'h2' : 'h1'

  useEffect(() => {
    document.title = `${pageTitle} | Open Online Forums`
  }, [pageTitle])

  useLayoutEffect(() => {
    const history = window.history
    const previousRestoration = history.scrollRestoration
    history.scrollRestoration = 'manual'

    function readHistory() {
      const pathname = window.location.pathname
      const path = parseSessionPath(pathname)
      setOpenSlug(path?.forumSlug === forum.slug ? path.sessionSlug : undefined)
      onSessionPathChange(pathname)
    }

    window.addEventListener('popstate', readHistory)
    return () => {
      history.scrollRestoration = previousRestoration
      window.removeEventListener('popstate', readHistory)
    }
  }, [forum.slug, onSessionPathChange])

  useLayoutEffect(() => {
    const target = collapseTarget.current
    if (!target) return
    collapseTarget.current = null

    const link = document.getElementById(`session-summary-${target.sessionId}`)
    const row = link?.closest('li')
    if (!row || !link) return

    link.focus({ preventScroll: true })
    const { top, height } = row.getBoundingClientRect()
    const visibleTop = Math.max(0, Math.min(target.top, window.innerHeight - height))
    window.scrollBy(0, top - visibleTop)
  }, [openSlug])

  function navigate(event: MouseEvent<HTMLAnchorElement>, sessionSlug?: string) {
    if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return

    event.preventDefault()
    if (!sessionSlug && openSession) {
      const row = event.currentTarget.closest('li')
      if (row) collapseTarget.current = { sessionId: openSession.id, top: row.getBoundingClientRect().top }
    }

    window.history.pushState(null, '', event.currentTarget.href)
    setOpenSlug(sessionSlug)
    onSessionPathChange(window.location.pathname)
  }

  const orderedSessions = oldestFirst ? sessions.toReversed() : sessions

  const updateSummary = useCallback((session: SessionDetails) => {
    setSessions(current => {
      const index = current.findIndex(summary => summary.id === session.id)
      const summary = current[index]
      if (!summary || summary.title === session.title) return current
      return current.with(index, { ...summary, title: session.title })
    })
  }, [])

  return (
    <main id="main-content">
      {forumHeader}
      <div className="shell session-content">
        {unavailable && (
          <div className="session-unavailable">
            <h1>Session unavailable</h1>
            <p role="alert">This session could not be opened. If you received this link, ask the sender to share it again.</p>
          </div>
        )}
        <section aria-labelledby="forum-sessions-title">
          <header className="session-list-heading">
            <ListHeading id="forum-sessions-title">Sessions</ListHeading>
            {sessions.length > 1 && (
              <button
                type="button"
                className="session-date-sort"
                aria-label={`Date, ${oldestFirst ? 'oldest' : 'newest'} first`}
                onClick={() => setOldestFirst(current => !current)}
              >
                Date <span aria-hidden="true">{oldestFirst ? '↑' : '↓'}</span>
              </button>
            )}
          </header>
          <ul className="session-list" role="list">
            {orderedSessions.map(summary => (
              <li key={summary.id}>
                {openSlug === summary.slug
                  ? <ExpandedSession
                      summary={summary}
                      loadSession={loadSession}
                      authorEditor={authorEditor}
                      updateSummary={updateSummary}
                      forumHref={forumHref}
                      collapse={navigate}
                    />
                  : <CollapsedSession summary={summary} open={navigate} />}
              </li>
            ))}
            <AddListRow href={addSessionHref} label="Add a session" />
          </ul>
        </section>
      </div>
    </main>
  )
}
