import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ForumBanner } from '../components/forum_banner.tsx'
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

function useRemoteValue<T>(load: () => Promise<T>) {
  const [result, setResult] = useState<LoadState<T>>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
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
  return { result, retry }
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
    <main className="shell state-page" id="main-content">
      <h1>{title}</h1>
      <p role="alert">{message}</p>
      {retry && <button className="button button-primary" type="button" onClick={retry}>Try again</button>}
    </main>
  )
}

function HomeRoute({ api }: { api: ParticipantApi }) {
  const { result, retry } = useRemoteValue(api.forums)
  const { result: accountState } = useRemoteValue(api.activeAccount)
  const { account, menu } = useAccount(api, accountState.state === 'ready' ? accountState.value : null)

  return (
    <>
      <SiteHeader account={menu} signInHref={!account && accountState.state !== 'loading' ? signInPath : undefined} />
      {result.state === 'loading' && <LoadingPage message="Opening the forum directory…" />}
      {result.state === 'failed' && (
        <UnavailablePage title="Forum directory unavailable" message="The forum directory could not be loaded." retry={retry} />
      )}
      {result.state === 'ready' && (
        <BrowseForumsPage forums={result.value} createForumHref={createForumPath} />
      )}
    </>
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

function PublicForumRoute({ api, forumSlug, sessionSlug, renderForumHeader }: Pick<ParticipantAppProps, 'api' | 'renderForumHeader'> & {
  forumSlug: string
  sessionSlug?: string
}) {
  const load = useCallback(async () => {
    const forum = await openForum(api, forumSlug)
    const summaries = await api.sessions(forum.id)
    return {
      forum,
      sessions: summaries.map(summary => ({ ...summary, href: sessionPath(forum.slug, summary.slug) })),
      forumHref: forumPath(forum.slug),
      addSessionHref: addSessionPath(forum.slug),
    }
  }, [api, forumSlug])
  const { result, retry } = useRemoteValue(load)
  const forumId = result.state === 'ready' ? result.value.forum.id : null
  const loadSession = useCallback(async (id: string) => {
    if (!forumId) throw new Error('This forum could not be opened.')
    return (await api.readSession(forumId, id)).session
  }, [api, forumId])
  const { result: accountState } = useRemoteValue(api.activeAccount)
  const { account, menu } = useAccount(api, accountState.state === 'ready' ? accountState.value : null)
  const [pagePath, setPagePath] = useState(window.location.pathname)

  return (
    <>
      <SiteHeader account={menu} signInHref={!account && accountState.state !== 'loading' ? signInReturnPath(pagePath) : undefined} />
      {result.state === 'loading' && <LoadingPage message={sessionSlug ? 'Opening the session…' : 'Opening the forum…'} />}
      {result.state === 'failed' && (
        <UnavailablePage
          title={sessionSlug ? 'Session unavailable' : 'Forum unavailable'}
          message={sessionSlug ? sessionUnavailableMessage : 'This forum could not be opened.'}
          retry={retry}
        />
      )}
      {result.state === 'ready' && (
        <ReadSessionPage
          {...result.value}
          initialSessionSlug={sessionSlug}
          loadSession={loadSession}
          authorEditor={account ? {
            did: account.did,
            save: (session, input) => api.editSession(session.forumId, session.id, input, account.did, session.editedAt ?? null),
          } : undefined}
          forumHeader={renderForumHeader?.(result.value.forum) ?? (
            <ForumBanner title={result.value.forum.name} description={result.value.forum.description} />
          )}
          onSessionPathChange={setPagePath}
        />
      )}
    </>
  )
}

export function ParticipantApp(props: ParticipantAppProps) {
  const { pathname } = window.location
  if (pathname === '/') return <HomeRoute api={props.api} />
  if (pathname === signInPath) return <SignInRoute {...props} />
  if (pathname === createForumPath) return <AuthorRoute {...props} forumSlug={null} />

  const editorForumSlug = parseAddSessionPath(pathname)
  if (editorForumSlug) return <AuthorRoute {...props} forumSlug={editorForumSlug} />

  const session = parseSessionPath(pathname)
  if (session) return <PublicForumRoute api={props.api} renderForumHeader={props.renderForumHeader} {...session} />

  const forumSlug = parseForumPath(pathname)
  if (forumSlug) return <PublicForumRoute api={props.api} renderForumHeader={props.renderForumHeader} forumSlug={forumSlug} />

  return (
    <>
      <SiteHeader />
      <UnavailablePage title="Page unavailable" message="This page could not be opened. Check the address and try again." />
    </>
  )
}
