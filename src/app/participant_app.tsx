import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Forum } from '../domain/forum.ts'
import type { Identity } from '../domain/identity.ts'
import type { SessionProposal } from '../domain/session_proposal.ts'
import type { CreateForumInput } from '../use_cases/create_forum/create_forum.ts'
import { CreateForumForm } from '../use_cases/create_forum/create_forum_form.tsx'
import type { ProposeSessionInput } from '../use_cases/propose_session/propose_session.ts'
import { ProposeSessionForm } from '../use_cases/propose_session/propose_session_form.tsx'
import { ReadProposalPage } from '../use_cases/read_proposal/read_proposal_page.tsx'
import { ForumBanner } from './forum_banner.tsx'
import { forumPath, parseForumPath, parseProposalPath, proposalPath } from './paths.ts'
import './participant_app.css'

export interface ParticipantApi {
  session: () => Promise<Identity | null>
  createForum: (input: CreateForumInput) => Promise<Forum>
  forum: (forumId: string) => Promise<Forum>
  publishProposal: (forumId: string, input: ProposeSessionInput) => Promise<SessionProposal>
  proposal: (forumId: string, proposalId: string) => Promise<{ forum: Forum; proposal: SessionProposal }>
}

interface ParticipantAppProps {
  api: ParticipantApi
  renderSignIn: (onSignIn: (identity: Identity) => void, inForum: boolean) => ReactNode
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

function SiteHeader({ identity }: { identity?: Identity }) {
  return (
    <header className="site-header">
      <div className="shell site-header-inner">
        <a className="brand" href="/">
          <span className="brand-icon" aria-hidden="true"><span /></span>
          Open Online Forum
        </a>
        {identity && <span className="account-label" aria-label="Signed in account">@{identity.handle}</span>}
      </div>
    </header>
  )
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

function AuthorRoute({ api, renderSignIn, forumId }: ParticipantAppProps & { forumId: string | null }) {
  const load = useCallback(async () => {
    const [identity, forum] = await Promise.all([api.session(), forumId ? api.forum(forumId) : null])
    return { identity, forum }
  }, [api, forumId])
  const { result, retry } = useRemoteValue(load)
  const [signedIn, setSignedIn] = useState<Identity>()
  const editorHeading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (signedIn) editorHeading.current?.focus()
  }, [signedIn])

  if (result.state === 'loading') return <>
    <SiteHeader />
    <LoadingPage message={forumId ? 'Opening the forum…' : 'Opening Open Online Forum…'} />
  </>
  if (result.state === 'failed') return <>
    <SiteHeader />
    <UnavailablePage
      title={forumId ? 'Forum unavailable' : 'Open Online Forum is unavailable'}
      message={forumId ? 'This forum could not be opened.' : 'The forum service could not be reached.'}
      retry={retry}
    />
  </>

  const identity = signedIn ?? result.value.identity
  const { forum } = result.value
  if (!identity) return <>
    <SiteHeader />
    <main className="shell landing" id="main-content">
      <ForumBanner
        title={forum?.name ?? 'Start a scientific forum'}
        description={forum ? forum.description : 'Create a forum, publish a session proposal, and share a link anyone can open.'}
      />
      {renderSignIn(setSignedIn, Boolean(forum))}
    </main>
  </>

  return (
    <>
      <SiteHeader identity={identity} />
      <main className="shell editor-layout" id="main-content">
        <header className="editor-context">
          <h1 className={forum ? 'editor-forum-name' : undefined} ref={editorHeading} tabIndex={-1}>
            {forum?.name ?? 'Create a forum'}
          </h1>
          {forum?.description && <p>{forum.description}</p>}
          {!forum && <p>Your forum’s name and founding description are permanent. You can publish a session proposal as soon as it opens.</p>}
        </header>
        <div className="editor-form">
          {forum ? (
            <section aria-labelledby="propose-session-title">
              <h2 className="editor-form-title" id="propose-session-title">Propose a session</h2>
              <ProposeSessionForm publish={async input => {
                const proposal = await api.publishProposal(forum.id, input)
                window.location.assign(proposalPath(forum.id, proposal.id))
              }} />
            </section>
          ) : (
            <CreateForumForm create={async input => {
              const created = await api.createForum(input)
              window.location.assign(forumPath(created.id))
            }} />
          )}
        </div>
      </main>
    </>
  )
}

const proposalUnavailableMessage = 'This proposal could not be opened. If you received this link, ask the sender to share it again.'

function ProposalRoute({ api, forumId, proposalId }: { api: ParticipantApi; forumId: string; proposalId: string }) {
  const load = useCallback(() => api.proposal(forumId, proposalId), [api, forumId, proposalId])
  const { result, retry } = useRemoteValue(load)
  return (
    <>
      <SiteHeader />
      {result.state === 'loading' && <LoadingPage message="Opening the proposal…" />}
      {result.state === 'failed' && <UnavailablePage title="Proposal unavailable" message={proposalUnavailableMessage} retry={retry} />}
      {result.state === 'ready' && (
        <ReadProposalPage
          {...result.value}
          href={new URL(proposalPath(result.value.forum.id, result.value.proposal.id), window.location.origin).href}
        />
      )}
    </>
  )
}

export function ParticipantApp(props: ParticipantAppProps) {
  const { pathname } = window.location
  const proposal = parseProposalPath(pathname)
  if (proposal) return <ProposalRoute api={props.api} {...proposal} />

  const forumId = parseForumPath(pathname)
  if (pathname === '/' || forumId) return <AuthorRoute {...props} forumId={forumId} />

  return (
    <>
      <SiteHeader />
      {pathname.split('/').includes('proposals')
        ? <UnavailablePage title="Proposal unavailable" message={proposalUnavailableMessage} />
        : <UnavailablePage title="Page unavailable" message="This page could not be opened. Check the address and try again." />}
    </>
  )
}
