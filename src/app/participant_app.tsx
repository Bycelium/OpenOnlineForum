import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { ForumBanner } from '../components/forum_banner.tsx'
import { ForumSessionsSkeleton, PendingForumBanner, useDelayedLoading } from '../components/public_loading.tsx'
import type { Account } from '../domain/account.ts'
import type { TalkInput } from '../domain/talk.ts'
import type { ForumView } from '../ports/queries/forum_queries.ts'
import type { SessionDetails, SessionPage, SessionSummary } from '../ports/queries/session_queries.ts'
import { BrowseForumsPage } from '../use_cases/browse_forums/browse_forums_page.tsx'
import type { CreateForumInput, CreateForumResult } from '../use_cases/create_forum/create_forum.ts'
import { CreateForumForm } from '../use_cases/create_forum/create_forum_form.tsx'
import { PublishTalkForm } from '../use_cases/publish_talk/publish_talk_form.tsx'
import { ReadSessionPage } from '../use_cases/read_session/read_session_page.tsx'
import { addSessionPath, createForumPath, forumPath, parseAddSessionPath, parseForumPath, parseSessionPath, safeSignInReturnPath, sessionPath, signInPath, signInReturnPath } from './paths.ts'
import { isPlainLinkClick } from './link_click.ts'
import { SiteHeader } from './site_header.tsx'
import './participant_app.css'

export interface ParticipantApi {
  activeAccount: () => Promise<Account | null>
  signOut: (expectedDid: string) => Promise<void>
  forums: () => Promise<readonly ForumView[]>
  findForumByName: (name: string) => Promise<ForumView | null>
  createForum: (input: CreateForumInput, expectedDid: string) => Promise<CreateForumResult>
  forum: (forumSlug: string) => Promise<ForumView | null>
  publishSession: (forumId: string, input: TalkInput, expectedDid: string) => Promise<SessionDetails>
  editSession: (forumId: string, sessionId: string, input: TalkInput, expectedDid: string, expectedEditedAt: string | null) => Promise<SessionDetails>
  sessions: (forumId: string) => Promise<readonly SessionSummary[]>
  readSession: (forumId: string, sessionId: string) => Promise<SessionPage>
}

interface ParticipantAppProps {
  api: ParticipantApi
  renderSignIn: (onSignIn: (account: Account) => void, returnTo: string, standalone: boolean) => ReactNode
  renderForumHeader?: (forum: ForumView) => ReactNode
}

type LoadState<T> = { state: 'loading' } | { state: 'failed' } | { state: 'ready'; value: T }

function useRemoteValue<T>(load?: () => Promise<T>) {
  const [result, setResult] = useState<LoadState<T>>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!load) return
    let active = true
    load().then(
      value => { if (active) setResult({ state: 'ready', value }) },
      () => { if (active) setResult({ state: 'failed' }) },
    )
    return () => { active = false }
  }, [load, attempt])

  function retry() {
    setResult({ state: 'loading' })
    setAttempt(current => current + 1)
  }
  return { result, retry, attempt }
}

function useAccount(api: ParticipantApi, initialAccount: Account | null) {
  const [changedAccount, setChangedAccount] = useState<Account | null>()
  const account = changedAccount === undefined ? initialAccount : changedAccount
  const menu = account ? {
    handle: account.handle,
    async signOut() {
      await api.signOut(account.did)
      setChangedAccount(null)
    },
  } : undefined

  return { account, menu, signIn: setChangedAccount }
}

function LoadingPage({ message }: { message: string }) {
  return <main className="shell state-page" id="main-content"><p role="status">{message}</p></main>
}

function UnavailablePage({ title, message, retry }: { title: string; message: string; retry?: () => void }) {
  return (
    <main className="shell state-page" id="main-content" tabIndex={-1}>
      <h1>{title}</h1>
      <p role="alert">{message}</p>
      {retry && <button className="button button-primary" type="button" onClick={retry}>Try again</button>}
    </main>
  )
}

function SignInRoute({ api, renderSignIn }: ParticipantAppProps) {
  const { result, retry } = useRemoteValue(api.activeAccount)
  const destination = safeSignInReturnPath(new URLSearchParams(window.location.search).get('returnTo'))

  useEffect(() => {
    if (result.state === 'ready' && result.value) window.location.replace(destination)
  }, [result, destination])

  return (
    <>
      <SiteHeader />
      <main id="main-content">
        <div className="shell">
          <div className="editor-form sign-in-layout">
            {result.state === 'loading' && <p role="status">Opening sign-in…</p>}
            {result.state === 'failed' && (
              <>
                <p role="alert">Sign-in could not be opened.</p>
                <button className="button button-primary" type="button" onClick={retry}>Try again</button>
              </>
            )}
            {result.state === 'ready' && !result.value && renderSignIn(() => window.location.replace(destination), destination, true)}
          </div>
        </div>
      </main>
    </>
  )
}

async function openForum(api: ParticipantApi, slug: string): Promise<ForumView> {
  const forum = await api.forum(slug)
  if (!forum) throw new Error('This forum could not be opened.')
  return forum
}

function AuthorRoute({ api, renderSignIn, forumSlug }: ParticipantAppProps & { forumSlug: string | null }) {
  const load = useCallback(async () => {
    const [account, forum] = await Promise.all([api.activeAccount(), forumSlug ? openForum(api, forumSlug) : null])
    return { account, forum }
  }, [api, forumSlug])
  const { result, retry } = useRemoteValue(load)
  const { account, menu, signIn } = useAccount(api, result.state === 'ready' ? result.value.account : null)
  const editorHeading = useRef<HTMLHeadingElement>(null)

  if (result.state === 'loading') return <>
    <SiteHeader />
    <LoadingPage message={forumSlug ? 'Opening the forum…' : 'Opening the forum creation form…'} />
  </>
  if (result.state === 'failed') return <>
    <SiteHeader />
    <UnavailablePage
      title={forumSlug ? 'Forum unavailable' : 'Open Online Forums is unavailable'}
      message={forumSlug ? 'This forum could not be opened.' : 'The forum service could not be reached.'}
      retry={retry}
    />
  </>

  const { forum } = result.value
  const creationDescription = account && !forum
    ? 'Your forum’s name and founding description are permanent. You can publish a session as soon as it opens.'
    : undefined

  return (
    <>
      <SiteHeader account={menu} />
      <main id="main-content">
        <ForumBanner
          title={forum?.name ?? 'Create a forum'}
          description={forum?.description ?? creationDescription}
          heading
          headingRef={editorHeading}
        />
        <div className="shell">
          <div className={`editor-form${!account ? ' sign-in-layout' : ''}`}>
            {!account ? (
              <section aria-labelledby="editor-sign-in-title">
                <h2 className="editor-form-title editor-sign-in-title" id="editor-sign-in-title">{forum ? 'Sign in to publish a session' : 'Sign in to create a forum'}</h2>
                {renderSignIn(signedInAccount => {
                  signIn(signedInAccount)
                  editorHeading.current?.focus()
                }, forumSlug ? addSessionPath(forumSlug) : createForumPath, false)}
              </section>
            ) : forum ? (
              <section aria-labelledby="add-session-title">
                <h2 className="editor-form-title" id="add-session-title">Add a session</h2>
                <PublishTalkForm publish={async input => {
                  const session = await api.publishSession(forum.id, input, account.did)
                  window.location.assign(sessionPath(forum.slug, session.slug))
                }} />
              </section>
            ) : (
              <CreateForumForm
                findForumByName={name => api.findForumByName(name)}
                create={async input => {
                  const result = await api.createForum(input, account.did)
                  if (result.ok) window.location.assign(forumPath(result.value.slug))
                  return result
                }}
              />
            )}
          </div>
        </div>
      </main>
    </>
  )
}

const sessionUnavailableMessage = 'This session could not be opened. If you received this link, ask the sender to share it again.'

type Visit = { id: number; pathname: string }
type Position = { x: number; y: number; focusId?: string }
type Restoration = { visitId: number; position?: Position }

function currentVisit(): Visit {
  const id: unknown = window.history.state?.publicForumVisit
  return { id: typeof id === 'number' ? id : 0, pathname: window.location.pathname }
}

function forumAt(pathname: string) {
  return parseSessionPath(pathname)?.forumSlug ?? parseForumPath(pathname)
}

function usePublicNavigation() {
  const [visit, setVisit] = useState(currentVisit)
  const current = useRef(visit)
  const nextId = useRef(visit.id)
  const positions = useRef(new Map<number, Position>())
  const directoryPosition = useRef<Position>(undefined)
  const restoration = useRef<Restoration>(undefined)

  const changeVisit = useCallback((next: Visit, fromHistory: boolean, source?: HTMLAnchorElement) => {
    const previous = current.current
    if (next.pathname === previous.pathname && next.id === previous.id) return

    const focused = source?.closest('main') ? source : document.activeElement
    const position = {
      x: window.scrollX, y: window.scrollY,
      focusId: focused?.closest('main') ? focused.id || undefined : undefined,
    }
    positions.current.set(previous.id, position)
    if (previous.pathname === '/') directoryPosition.current = position

    const previousForum = forumAt(previous.pathname)
    const sameForum = previousForum !== null && previousForum === forumAt(next.pathname)
    const restore = !sameForum || (fromHistory && !parseSessionPath(next.pathname))
    restoration.current = restore ? {
      visitId: next.id,
      position: fromHistory ? positions.current.get(next.id) : next.pathname === '/' ? directoryPosition.current : undefined,
    } : undefined
    current.current = next
    setVisit(next)
  }, [])

  useLayoutEffect(() => {
    const previousRestoration = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'

    function pop() {
      const target = currentVisit()
      nextId.current = Math.max(nextId.current, target.id)
      changeVisit(target, true)
    }
    window.addEventListener('popstate', pop)
    return () => {
      window.removeEventListener('popstate', pop)
      window.history.scrollRestoration = previousRestoration
    }
  }, [changeVisit])

  const navigate = useCallback((event: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (!isPlainLinkClick(event)) return
    const target = new URL(href, window.location.href)
    if (target.origin !== window.location.origin) return
    event.preventDefault()
    if (target.href === window.location.href) return
    const id = ++nextId.current
    window.history.pushState({ publicForumVisit: id }, '', target)
    changeVisit({ id, pathname: target.pathname }, false, event.currentTarget)
  }, [changeVisit])

  const restorePosition = useCallback((contentReady: boolean) => {
    const pending = restoration.current
    if (!pending || pending.visitId !== visit.id || (pending.position && !contentReady)) return
    restoration.current = undefined
    const position = pending.position
    const main = document.getElementById('main-content')
    const focused = position?.focusId && document.getElementById(position.focusId)
    const isSession = parseSessionPath(visit.pathname) !== null
    const target = focused || (!isSession && main)
    if (target) target.focus({ preventScroll: true })
    if (position || !isSession) window.scrollTo(position?.x ?? 0, position?.y ?? 0)
  }, [visit])

  return { pathname: visit.pathname, navigate, restorePosition }
}

type PublicNavigation = Pick<ReturnType<typeof usePublicNavigation>, 'navigate' | 'restorePosition'>

function HomeRoute({ api, cachedForums, onDirectoryLoaded, navigate, restorePosition }: PublicNavigation & {
  api: ParticipantApi
  cachedForums?: readonly ForumView[]
  onDirectoryLoaded: (forums: readonly ForumView[]) => void
}) {
  const { result, retry, attempt } = useRemoteValue(api.forums)
  const forums = result.state === 'ready' ? result.value : cachedForums
  const loading = result.state === 'loading' && forums === undefined
  const showSkeleton = useDelayedLoading(loading, attempt)

  useLayoutEffect(() => { document.title = 'Open Online Forums' }, [])
  useLayoutEffect(() => { restorePosition(!loading) }, [loading, restorePosition])
  useLayoutEffect(() => {
    if (result.state === 'ready') onDirectoryLoaded(result.value)
  }, [onDirectoryLoaded, result])

  return (
    <BrowseForumsPage
      forums={forums}
      createForumHref={createForumPath}
      onOpenForum={(event, forum) => navigate(event, forumPath(forum.slug))}
      loading={loading}
      showSkeleton={showSkeleton}
      retry={result.state === 'failed' ? retry : undefined}
    />
  )
}

function PublicForumRoute({ api, account, forumSlug, sessionSlug, knownForum, renderForumHeader, navigate, restorePosition }:
  Pick<ParticipantAppProps, 'api' | 'renderForumHeader'> & PublicNavigation & {
  account: Account | null
  forumSlug: string
  sessionSlug?: string
  knownForum?: ForumView
}) {
  const lookup = useMemo(() => knownForum ? undefined : () => openForum(api, forumSlug), [api, forumSlug, knownForum])
  const forumLookup = useRemoteValue(lookup)
  const forum = knownForum ?? (forumLookup.result.state === 'ready' ? forumLookup.result.value : undefined)
  const forumId = forum?.id
  const list = useMemo(() => forumId === undefined ? undefined : () => api.sessions(forumId), [api, forumId])
  const sessionList = useRemoteValue(list)
  const summaries = sessionList.result.state === 'ready' ? sessionList.result.value : undefined
  const sessions = useMemo(() => summaries?.map(summary => ({ ...summary, href: sessionPath(forumSlug, summary.slug) })), [forumSlug, summaries])
  const forumUnavailable = !forum && forumLookup.result.state === 'failed'
  const loading = !forumUnavailable && sessionList.result.state === 'loading'
  const showSkeleton = useDelayedLoading(loading, forumLookup.attempt + sessionList.attempt)
  const loadSession = useCallback(async (id: string) => {
    if (!forumId) throw new Error('This forum could not be opened.')
    return (await api.readSession(forumId, id)).session
  }, [api, forumId])

  useLayoutEffect(() => {
    if (sessions) return
    const title = forumUnavailable ? (sessionSlug ? 'Session unavailable' : 'Forum unavailable') : forum?.name
    document.title = title ? `${title} | Open Online Forums` : 'Open Online Forums'
  }, [forum, forumUnavailable, sessionSlug, sessions])
  useLayoutEffect(() => { restorePosition(!loading) }, [loading, restorePosition, sessionSlug])

  if (forumUnavailable) return (
    <UnavailablePage
      title={sessionSlug ? 'Session unavailable' : 'Forum unavailable'}
      message={sessionSlug ? sessionUnavailableMessage : 'This forum could not be opened.'}
      retry={forumLookup.retry}
    />
  )

  const ListHeading = sessionSlug ? 'h2' : 'h1'

  return (
    <main id="main-content" tabIndex={-1}>
      {forum ? (renderForumHeader?.(forum) ?? <ForumBanner title={forum.name} description={forum.description} />)
        : <PendingForumBanner showSkeleton={showSkeleton} />}
      {loading && <p className="visually-hidden" role="status">Loading sessions…</p>}
      {forum && sessions ? (
        <ReadSessionPage
          forum={forum}
          sessions={sessions}
          sessionSlug={sessionSlug}
          loadSession={loadSession}
          authorEditor={account ? {
            did: account.did,
            save: (session, input) => api.editSession(session.forumId, session.id, input, account.did, session.editedAt ?? null),
          } : undefined}
          forumHref={forumPath(forumSlug)}
          addSessionHref={addSessionPath(forumSlug)}
          onNavigate={navigate}
        />
      ) : (
        <div className="shell session-content">
          <section aria-labelledby="forum-sessions-title" aria-busy={loading}>
            <header className="session-list-heading">
              <ListHeading id="forum-sessions-title">Sessions</ListHeading>
            </header>
            {showSkeleton && <ForumSessionsSkeleton />}
            {sessionList.result.state === 'failed' && (
              <>
                <p role="alert">The session list could not be loaded.</p>
                <button className="button button-primary" type="button" onClick={sessionList.retry}>Try again</button>
              </>
            )}
          </section>
        </div>
      )}
    </main>
  )
}

function PublicRoutes({ api, renderForumHeader }: ParticipantAppProps) {
  const { pathname, navigate, restorePosition } = usePublicNavigation()
  const [directory, setDirectory] = useState<readonly ForumView[]>()
  const { result: accountState } = useRemoteValue(api.activeAccount)
  const { account, menu } = useAccount(api, accountState.state === 'ready' ? accountState.value : null)
  const session = parseSessionPath(pathname)
  const forumSlug = session?.forumSlug ?? parseForumPath(pathname)
  const signInHref = pathname === '/' ? signInPath : signInReturnPath(pathname)

  return (
    <>
      <SiteHeader
        account={menu}
        signInHref={!account && accountState.state !== 'loading' ? signInHref : undefined}
        onHome={event => navigate(event, '/')}
      />
      {pathname === '/' ? (
        <HomeRoute
          api={api}
          cachedForums={directory}
          onDirectoryLoaded={setDirectory}
          navigate={navigate}
          restorePosition={restorePosition}
        />
      ) : forumSlug && (
        <PublicForumRoute
          key={forumSlug}
          api={api}
          account={account}
          forumSlug={forumSlug}
          sessionSlug={session?.sessionSlug}
          knownForum={directory?.find(forum => forum.slug === forumSlug)}
          renderForumHeader={renderForumHeader}
          navigate={navigate}
          restorePosition={restorePosition}
        />
      )}
    </>
  )
}

export function ParticipantApp(props: ParticipantAppProps) {
  const { pathname } = window.location
  if (pathname === signInPath) return <SignInRoute {...props} />
  if (pathname === createForumPath) return <AuthorRoute {...props} forumSlug={null} />

  const editorForumSlug = parseAddSessionPath(pathname)
  if (editorForumSlug) return <AuthorRoute {...props} forumSlug={editorForumSlug} />

  if (pathname === '/' || parseForumPath(pathname) || parseSessionPath(pathname)) return <PublicRoutes {...props} />

  return (
    <>
      <SiteHeader />
      <UnavailablePage title="Page unavailable" message="This page could not be opened. Check the address and try again." />
    </>
  )
}
