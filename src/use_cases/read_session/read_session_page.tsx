import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { isPlainLinkClick } from '../../app/link_click.ts'
import { AddListRow } from '../../components/add_list_row.tsx'
import { useDelayedLoading } from '../../components/public_loading.tsx'
import type { AuthorProfile } from '../../ports/queries/author_profiles.ts'
import type { TalkInput } from '../../domain/talk.ts'
import type { SessionInterest } from '../../ports/queries/interest_queries.ts'
import type { ForumView } from '../../ports/queries/forum_queries.ts'
import type { SessionDetails, SessionSummary } from '../../ports/queries/session_queries.ts'
import { EditTalkForm } from '../edit_talk/edit_talk_form.tsx'
import { AuthorInterestError, InterestAction } from '../mark_interest/interest_action.tsx'
import type { useForumInterests } from '../mark_interest/use_forum_interests.tsx'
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
  authorProfiles?: ReadonlyMap<string, AuthorProfile>
  sessionSlug?: string
  loadSession: (sessionId: string) => Promise<SessionDetails>
  authorEditor?: AuthorEditor
  interests: ReturnType<typeof useForumInterests>
  interestsOnly: boolean
  signedIn: boolean
  toggleInterest: (session: LinkedSession, interested: boolean) => Promise<void>
  addSessionHref: string
  forumHref: string
  onNavigate: (event: MouseEvent<HTMLAnchorElement>, href: string) => void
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

function SessionAuthor({ handle, profile }: { handle: string; profile?: AuthorProfile }) {
  const [failedAvatar, setFailedAvatar] = useState<string>()
  const name = profile?.displayName?.trim()
  const avatar = profile?.avatar
  const publishedHandle = `@${handle}`
  const matchingName = name?.replace(/^@/, '').toLowerCase() === handle.toLowerCase()

  return (
    <span className="session-summary-author" title={publishedHandle}>
      <span className="visually-hidden">Published by </span>
      {avatar && avatar !== failedAvatar && (
        <img
          className="session-author-avatar"
          src={avatar}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailedAvatar(avatar)}
        />
      )}
      <span className="session-author-text">
        <bdi className="session-author-name" aria-hidden={matchingName}>{name || publishedHandle}</bdi>
        {name && !matchingName && <bdi className="session-author-handle" aria-hidden="true">{publishedHandle}</bdi>}
      </span>
      {name && <span className="visually-hidden"> {matchingName ? publishedHandle : `(${publishedHandle})`}</span>}
    </span>
  )
}

function SessionDetailsSkeleton() {
  return (
    <div className="loading-skeleton session-details-skeleton" aria-hidden="true">
      <div className="session-abstract">
        <span className="skeleton-bar" />
        <span className="skeleton-bar" />
      </div>
      <div className="session-details">
        <span className="skeleton-bar" />
        <span className="skeleton-bar" />
      </div>
    </div>
  )
}

function SessionRow({
  summary, authorProfile, open, href, loadSession, authorEditor, updateSummary, forumHref, navigate, collapse,
  interest, change, toggleInterest, onAuthorPress,
}: {
  summary: LinkedSession
  authorProfile?: AuthorProfile
  open: boolean
  href: string
  loadSession: ReadSessionPageProps['loadSession']
  authorEditor?: AuthorEditor
  updateSummary: (session: SessionDetails) => void
  interest?: SessionInterest
  change?: true | string
  toggleInterest: ReadSessionPageProps['toggleInterest']
  forumHref: string
  navigate: ReadSessionPageProps['onNavigate']
  collapse: (event: MouseEvent<HTMLAnchorElement>) => void
  onAuthorPress: (hand: SVGSVGElement | null) => void
}) {
  const id = `session-summary-${summary.id}`
  const titleId = `${id}-title`
  const metadataId = `${id}-metadata`
  const Title = open ? 'h1' : 'span'
  const post = useRef<HTMLElement>(null)
  const editButton = useRef<HTMLButtonElement>(null)
  const focusAfterEditing = useRef<'session' | 'edit' | null>(null)
  const openingScroll = useRef<number | null>(null)
  const [details, setDetails] = useState<SessionLoadState>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [editing, setEditing] = useState(false)
  const loading = open && details.state === 'loading'
  const showSkeleton = useDelayedLoading(loading, attempt)

  useEffect(() => {
    if (!open) return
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
  }, [open, summary.id, loadSession, attempt, updateSummary])

  useLayoutEffect(() => {
    const article = post.current
    if (!article) return
    if (!open) {
      openingScroll.current = null
      setDetails(current => current.state === 'loading' ? current : { state: 'loading' })
      setEditing(false)
      return
    }

    const { top, bottom } = article.getBoundingClientRect()
    if (top < 0 || bottom > window.innerHeight) article.scrollIntoView({ block: 'start' })
    if (document.activeElement?.id !== id) article.focus({ preventScroll: true })
    openingScroll.current = window.scrollY

    function clearOpeningScroll() {
      if (openingScroll.current === window.scrollY) return
      openingScroll.current = null
      window.removeEventListener('scroll', clearOpeningScroll)
    }

    window.addEventListener('scroll', clearOpeningScroll, { passive: true })
    return () => window.removeEventListener('scroll', clearOpeningScroll)
  }, [id, open])

  useLayoutEffect(() => {
    const article = post.current
    if (!open || details.state === 'loading' || !article || openingScroll.current !== window.scrollY) return

    openingScroll.current = null
    if (article.getBoundingClientRect().bottom > window.innerHeight) article.scrollIntoView({ block: 'nearest' })
  }, [open, details.state])

  useLayoutEffect(() => {
    if (editing || !focusAfterEditing.current) return
    const target = focusAfterEditing.current === 'session' ? post : editButton
    focusAfterEditing.current = null
    target.current?.focus()
  }, [editing])

  function retry() {
    post.current?.focus({ preventScroll: true })
    setDetails({ state: 'loading' })
    setAttempt(count => count + 1)
  }

  const published = open && details.state === 'ready' ? details.session : undefined
  const session = published ?? summary
  const editor = published && authorEditor?.did === published.author.did ? authorEditor : undefined
  const showEditor = published && editor && editing
  const canBookmark = authorEditor?.did !== session.author.did
  const pending = change === true
  const problem = typeof change === 'string' ? change : undefined
  const toggle = () => { void toggleInterest(summary, !interest?.interested) }
  const editedDate = published?.editedAt && (
    <p className="session-edited">Edited <PublicationDate publishedAt={published.editedAt} /></p>
  )

  return (
    <article
      className="session-post"
      role={open ? undefined : 'presentation'}
      aria-label={showEditor ? 'Edit session' : undefined}
      aria-labelledby={open && !showEditor ? titleId : undefined}
      tabIndex={open ? -1 : undefined}
      ref={post}
    >
      {showEditor ? (
        <EditTalkForm
          initial={published}
          save={async input => {
            const updated = await editor.save(published, input)
            setDetails({ state: 'ready', session: updated })
            updateSummary(updated)
            focusAfterEditing.current = 'session'
            setEditing(false)
          }}
          cancel={() => {
            focusAfterEditing.current = 'edit'
            setEditing(false)
          }}
        >
          <div className="session-byline">
            <TalkLabel />
            <p>Published by <strong>@{session.author.handle}</strong></p>
            <PublicationDate publishedAt={session.publishedAt} />
            {editedDate}
          </div>
        </EditTalkForm>
      ) : (
        <>
          <header className="session-row">
            <a
              className="list-row-link session-summary"
              id={id}
              data-session-control
              href={open ? forumHref : href}
              aria-label={open ? 'Collapse session' : undefined}
              aria-labelledby={open ? undefined : titleId}
              aria-describedby={metadataId}
              aria-expanded={open}
              onClick={open ? collapse : event => navigate(event, href)}
            >
              <Title className="session-summary-title" aria-labelledby={open ? titleId : undefined}>
                <span id={titleId}>{session.title}</span>
              </Title>
              <span className="session-summary-meta" id={metadataId}>
                <TalkLabel />
                <SessionAuthor handle={session.author.handle} profile={authorProfile} />
                <PublicationDate publishedAt={session.publishedAt} />
              </span>
            </a>
            {interest && (
              <div className="session-row-interest">
                <InterestAction
                  count={interest.count}
                  selected={interest.interested}
                  pending={pending}
                  onToggle={canBookmark ? toggle : undefined}
                  onAuthorPress={onAuthorPress}
                />
              </div>
            )}
          </header>
          {pending && <p className="visually-hidden" role="status">Saving interest…</p>}
          {problem && (
            <div className="interest-error">
              <p className="form-problem" role="alert">{problem}</p>
              <button className="button" type="button" onClick={toggle}>Try again</button>
            </div>
          )}
          {open && (
            <div className="session-panel">
              {loading && <p className="visually-hidden" role="status">Loading session details…</p>}
              <div className="session-actions">
                {editor && (
                  <button
                    className="button session-icon-button"
                    type="button"
                    data-session-control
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
              </div>
              <div className="session-panel-body" aria-busy={loading}>
                {details.state === 'failed' && (
                  <div className="session-load-error">
                    <p className="session-status" role="alert">This session could not be opened.</p>
                    <button className="button button-primary" type="button" onClick={retry}>Try again</button>
                  </div>
                )}
                {showSkeleton && <SessionDetailsSkeleton />}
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
                    {editedDate}
                  </>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </article>
  )
}

function moveSessionFocus(event: KeyboardEvent<HTMLUListElement>) {
  const { key, target } = event
  if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(key)) return
  if (event.defaultPrevented || event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (!(target instanceof HTMLElement)) return

  const row = target.closest('li')
  if (row?.parentElement !== event.currentTarget) return
  if (row.querySelector('button[data-session-control][aria-expanded="true"]')) return

  const title = row.querySelector<HTMLAnchorElement>('a[data-session-control]')
  if (!title) return
  const controls = Array.from(row.querySelectorAll<HTMLElement>('[data-session-control]'))
  const current = target.matches('.session-post[tabindex="-1"]') ? title : target
  const index = controls.indexOf(current)
  if (index === -1) return

  event.preventDefault()
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    controls[index + (key === 'ArrowLeft' ? -1 : 1)]?.focus()
    return
  }

  const adjacent = key === 'ArrowUp' ? row.previousElementSibling : row.nextElementSibling
  const destination = adjacent?.querySelector<HTMLAnchorElement>('a[data-session-control]')
  if (!destination) return

  const expanded = title.getAttribute('aria-expanded') === 'true'
  destination.focus({ preventScroll: expanded })
  if (expanded) destination.click()
}

export function ReadSessionPage({
  forum, sessions: initialSessions, authorProfiles, sessionSlug: openSlug, loadSession, authorEditor,
  interests, interestsOnly, signedIn, toggleInterest, addSessionHref, forumHref, onNavigate,
}: ReadSessionPageProps) {
  const [sessions, setSessions] = useState(initialSessions)
  const [oldestFirst, setOldestFirst] = useState(false)
  const [authorInterestError, setAuthorInterestError] = useState(0)
  const authorHandShake = useRef<Animation>(null)
  const collapseTarget = useRef<{ sessionId: string; top: number } | null>(null)
  const openSession = sessions.find(session => session.slug === openSlug)
  const unavailable = openSlug !== undefined && openSession === undefined
  const pageTitle = openSession?.title ?? (unavailable ? 'Session unavailable' : forum.name)
  const ListHeading = openSlug ? 'h2' : 'h1'

  const dismissAuthorInterestError = useCallback(() => setAuthorInterestError(0), [])

  useLayoutEffect(() => {
    dismissAuthorInterestError()
    return () => authorHandShake.current?.cancel()
  }, [dismissAuthorInterestError, forum.id, interestsOnly, openSlug, signedIn])

  function showAuthorInterestError(hand: SVGSVGElement | null) {
    authorHandShake.current?.cancel()
    if (hand && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      authorHandShake.current = hand.animate(
        [0, -3, 3, -2, 2, 0].map(x => ({ transform: `translateX(${x}px)` })),
        { duration: 300, easing: 'ease-in-out' },
      )
    }
    setAuthorInterestError(occurrence => occurrence + 1)
  }

  useEffect(() => {
    document.title = `${pageTitle} | Open Online Forums`
  }, [pageTitle])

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

  function collapse(event: MouseEvent<HTMLAnchorElement>) {
    if (!isPlainLinkClick(event)) return

    if (openSession) {
      const row = event.currentTarget.closest('li')
      if (row) collapseTarget.current = { sessionId: openSession.id, top: row.getBoundingClientRect().top }
    }

    onNavigate(event, event.currentTarget.href)
  }

  const openInterest = openSession && interests.values?.get(openSession.id)
  const withInterests = (href: string) => `${href}?interests=mine`
  const listHref = interestsOnly ? withInterests(forumHref) : forumHref
  const allHref = openSession?.href ?? forumHref
  const myHref = withInterests(openInterest?.interested && openSession ? openSession.href : forumHref)
  const visibleSessions = interestsOnly
    ? sessions.filter(session => session.slug === openSlug || interests.values?.get(session.id)?.interested)
    : sessions
  const orderedSessions = oldestFirst ? visibleSessions.toReversed() : visibleSessions

  const updateSummary = useCallback((session: SessionDetails) => {
    setSessions(current => {
      const index = current.findIndex(summary => summary.id === session.id)
      const summary = current[index]
      if (!summary || summary.title === session.title) return current
      return current.with(index, { ...summary, title: session.title })
    })
  }, [])

  return (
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
          <div className="session-list-controls">
            {signedIn && sessions.length > 0 && (
              <a
                className="session-interest-filter"
                id="my-interests"
                href={interestsOnly ? allHref : myHref}
                aria-current={interestsOnly ? 'true' : undefined}
                onClick={event => onNavigate(event, event.currentTarget.href)}
              >
                My interests
              </a>
            )}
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
          </div>
        </header>
        {interestsOnly && !interests.values && !interests.failed && <p role="status">Loading your interests…</p>}
        {interests.failed && (
          <div className="interest-error">
            <p className="form-problem" role="alert">Session interests could not be loaded.</p>
            <button className="button" type="button" onClick={interests.retry}>Try again</button>
          </div>
        )}
        {interestsOnly && interests.values && orderedSessions.length === 0 && (
          <p className="session-empty-interests">
            No sessions in your interests yet.{' '}
            <a href={forumHref} onClick={event => onNavigate(event, forumHref)}>Show all sessions</a>
          </p>
        )}
        <ul className="session-list" role="list" onKeyDown={moveSessionFocus}>
          {orderedSessions.map(summary => (
            <li key={summary.id}>
              <SessionRow
                summary={summary}
                authorProfile={authorProfiles?.get(summary.author.did)}
                open={openSlug === summary.slug}
                href={interestsOnly ? withInterests(summary.href) : summary.href}
                loadSession={loadSession}
                authorEditor={authorEditor}
                updateSummary={updateSummary}
                forumHref={listHref}
                navigate={onNavigate}
                collapse={collapse}
                interest={interests.values?.get(summary.id)}
                change={interests.changes.get(summary.id)}
                toggleInterest={toggleInterest}
                onAuthorPress={showAuthorInterestError}
              />
            </li>
          ))}
          <AddListRow href={addSessionHref} label="Add a session" />
        </ul>
      </section>
      {authorInterestError > 0 && <AuthorInterestError occurrence={authorInterestError} dismiss={dismissAuthorInterestError} />}
    </div>
  )
}
