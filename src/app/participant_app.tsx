import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { ForumBanner } from '../components/forum_banner.tsx'
import type { Forum } from '../domain/forum.ts'
import type { Identity } from '../domain/identity.ts'
import type { Session } from '../domain/session.ts'
import type { ProposalSummary } from '../ports/forum_repository.ts'
import { BrowseForumsPage } from '../use_cases/browse_forums/browse_forums_page.tsx'
import type { CreateForumInput, CreateForumResult } from '../use_cases/create_forum/create_forum.ts'
import { CreateForumForm } from '../use_cases/create_forum/create_forum_form.tsx'
import type { ProposeTalkInput } from '../use_cases/propose_talk/propose_talk.ts'
import { ProposeTalkForm } from '../use_cases/propose_talk/propose_talk_form.tsx'
import { ReadProposalPage } from '../use_cases/read_proposal/read_proposal_page.tsx'
import { SubscribeToForumEmails } from '../use_cases/subscribe_to_forum_emails/subscribe_to_forum_emails.tsx'
import { AccountMenu, type AccountMenuProps } from './account_menu.tsx'
import { createForumPath, emailPrivacyPath, forumPath, parseForumPath, parseProposalPath, parseProposeSessionPath, proposalPath, proposeSessionPath, signInPath, signInReturnPath } from './paths.ts'
import './participant_app.css'

export interface ParticipantApi {
  session: () => Promise<Identity | null>
  signOut: (expectedDid: string) => Promise<void>
  forums: () => Promise<readonly Forum[]>
  findForumByName: (name: string) => Promise<Forum | null>
  createForum: (input: CreateForumInput, expectedDid: string) => Promise<CreateForumResult>
  forum: (forumSlug: string) => Promise<Forum | null>
  publishProposal: (forumId: string, input: ProposeTalkInput, expectedDid: string) => Promise<Session>
  proposals: (forumId: string) => Promise<readonly ProposalSummary[]>
  proposal: (forumId: string, proposalId: string) => Promise<{ forum: Forum; proposal: Session }>
  subscribeToForum: (forumId: string, email: string) => Promise<void>
}

interface ParticipantAppProps {
  api: ParticipantApi
  renderSignIn: (onSignIn: (identity: Identity) => void) => ReactNode
  demoInboxHref?: string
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

function useAccount(api: ParticipantApi, initialIdentity: Identity | null) {
  const [changedIdentity, setChangedIdentity] = useState<Identity | null>()
  const identity = changedIdentity === undefined ? initialIdentity : changedIdentity
  const account = identity ? {
    handle: identity.handle,
    async signOut() {
      await api.signOut(identity.did)
      setChangedIdentity(null)
    },
  } : undefined

  return { account, identity, signIn: setChangedIdentity }
}

function SiteHeader({ account, signInHref }: { account?: AccountMenuProps; signInHref?: string }) {
  const homeLink = useRef<HTMLAnchorElement>(null)

  return (
    <header className="site-header">
      <div className="shell site-header-inner">
        <a className="brand" href="/" ref={homeLink}>
          <span className="brand-icon" aria-hidden="true"><span /></span>
          Open Online Forums
        </a>
        {account && <AccountMenu {...account} afterSignOut={() => homeLink.current?.focus({ preventScroll: true })} />}
        {signInHref && <a className="button button-primary site-header-sign-in" href={signInHref}>Sign in</a>}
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

function HomeRoute({ api }: { api: ParticipantApi }) {
  const { result, retry } = useRemoteValue(api.forums)
  const { result: session } = useRemoteValue(api.session)
  const { account } = useAccount(api, session.state === 'ready' ? session.value : null)

  return (
    <>
      <SiteHeader account={account} signInHref={!account && session.state !== 'loading' ? signInPath : undefined} />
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
  const { result, retry } = useRemoteValue(api.session)
  const returnTo = new URLSearchParams(window.location.search).get('returnTo')
  const destination = returnTo && (parseForumPath(returnTo) || parseProposalPath(returnTo))
    ? returnTo
    : '/'

  useEffect(() => {
    if (result.state === 'ready' && result.value) window.location.replace(destination)
  }, [result, destination])

  return (
    <>
      <SiteHeader />
      <main id="main-content">
        <ForumBanner title="Sign in" heading />
        <div className="shell">
          <div className="editor-form">
            {result.state === 'loading' && <p role="status">Opening sign-in…</p>}
            {result.state === 'failed' && (
              <>
                <p role="alert">Sign-in could not be opened.</p>
                <button className="button button-primary" type="button" onClick={retry}>Try again</button>
              </>
            )}
            {result.state === 'ready' && !result.value && renderSignIn(() => window.location.replace(destination))}
          </div>
        </div>
      </main>
    </>
  )
}

async function openForum(api: ParticipantApi, slug: string): Promise<Forum> {
  const forum = await api.forum(slug)
  if (!forum) throw new Error('This forum could not be opened.')
  return forum
}

function AuthorRoute({ api, renderSignIn, forumSlug }: ParticipantAppProps & { forumSlug: string | null }) {
  const load = useCallback(async () => {
    const [identity, forum] = await Promise.all([api.session(), forumSlug ? openForum(api, forumSlug) : null])
    return { identity, forum }
  }, [api, forumSlug])
  const { result, retry } = useRemoteValue(load)
  const { account, identity, signIn } = useAccount(api, result.state === 'ready' ? result.value.identity : null)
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
  const creationDescription = identity && !forum
    ? 'Your forum’s name and founding description are permanent. You can publish a session proposal as soon as it opens.'
    : undefined

  return (
    <>
      <SiteHeader account={account} />
      <main id="main-content">
        <ForumBanner
          title={forum?.name ?? 'Create a forum'}
          description={forum?.description ?? creationDescription}
          heading
          headingRef={editorHeading}
        />
        <div className="shell">
          <div className="editor-form">
            {!identity ? (
              <section aria-labelledby="editor-sign-in-title">
                <h2 className="editor-form-title" id="editor-sign-in-title">{forum ? 'Sign in to publish a proposal' : 'Sign in to create a forum'}</h2>
                {renderSignIn(signedInIdentity => {
                  signIn(signedInIdentity)
                  editorHeading.current?.focus()
                })}
              </section>
            ) : forum ? (
              <section aria-labelledby="propose-session-title">
                <h2 className="editor-form-title" id="propose-session-title">Propose a session</h2>
                <ProposeTalkForm publish={async input => {
                  const proposal = await api.publishProposal(forum.id, input, identity.did)
                  window.location.assign(proposalPath(forum.slug, proposal.slug))
                }} />
              </section>
            ) : (
              <CreateForumForm
                findForumByName={name => api.findForumByName(name)}
                create={async input => {
                  const result = await api.createForum(input, identity.did)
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

const proposalUnavailableMessage = 'This proposal could not be opened. If you received this link, ask the sender to share it again.'

function PublicForumRoute({ api, forumSlug, proposalSlug, demoInboxHref }: Pick<ParticipantAppProps, 'api' | 'demoInboxHref'> & {
  forumSlug: string
  proposalSlug?: string
}) {
  const load = useCallback(async () => {
    const forum = await openForum(api, forumSlug)
    const summaries = await api.proposals(forum.id)
    return {
      forum,
      proposals: summaries.map(summary => ({ ...summary, href: proposalPath(forum.slug, summary.slug) })),
      forumHref: forumPath(forum.slug),
      proposeHref: proposeSessionPath(forum.slug),
    }
  }, [api, forumSlug])
  const { result, retry } = useRemoteValue(load)
  const forumId = result.state === 'ready' ? result.value.forum.id : null
  const loadProposal = useCallback(async (id: string) => {
    if (!forumId) throw new Error('This forum could not be opened.')
    return (await api.proposal(forumId, id)).proposal
  }, [api, forumId])
  const { result: session } = useRemoteValue(api.session)
  const { account } = useAccount(api, session.state === 'ready' ? session.value : null)
  const [pagePath, setPagePath] = useState(window.location.pathname)

  return (
    <>
      <SiteHeader account={account} signInHref={!account && session.state !== 'loading' ? signInReturnPath(pagePath) : undefined} />
      {result.state === 'loading' && <LoadingPage message={proposalSlug ? 'Opening the proposal…' : 'Opening the forum…'} />}
      {result.state === 'failed' && (
        <UnavailablePage
          title={proposalSlug ? 'Proposal unavailable' : 'Forum unavailable'}
          message={proposalSlug ? proposalUnavailableMessage : 'This forum could not be opened.'}
          retry={retry}
        />
      )}
      {result.state === 'ready' && (
        <ReadProposalPage
          {...result.value}
          initialProposalSlug={proposalSlug}
          loadProposal={loadProposal}
          forumHeader={<SubscribeToForumEmails forum={result.value.forum} subscribe={api.subscribeToForum} demoInboxHref={demoInboxHref} />}
          onProposalPathChange={setPagePath}
        />
      )}
    </>
  )
}

function EmailPrivacyRoute({ demoInboxHref }: Pick<ParticipantAppProps, 'demoInboxHref'>) {
  return (
    <>
      <SiteHeader />
      <main id="main-content">
        <ForumBanner title="Privacy information" heading />
        <div className="shell">
          <section className="editor-form" aria-labelledby="email-privacy-title">
            <h2 id="email-privacy-title">Proposal emails</h2>
            {demoInboxHref && <p>Use an example email address in this demo. Messages stay in the local <a href={demoInboxHref}>Demo inbox</a>.</p>}
            <p>Open Online Forums uses your address to send you each new proposal from the forum you subscribe to. Your email address stays private from other readers, forum creators, and proposal authors.</p>
            <p>Each email includes an Unsubscribe link that stops proposal emails to that address for that forum.</p>
          </section>
        </div>
      </main>
    </>
  )
}

function ParticipantRoute(props: ParticipantAppProps) {
  const { pathname } = window.location
  if (pathname === '/') return <HomeRoute api={props.api} />
  if (pathname === signInPath) return <SignInRoute {...props} />
  if (pathname === createForumPath) return <AuthorRoute {...props} forumSlug={null} />
  if (pathname === emailPrivacyPath) return <EmailPrivacyRoute demoInboxHref={props.demoInboxHref} />

  const editorForumSlug = parseProposeSessionPath(pathname)
  if (editorForumSlug) return <AuthorRoute {...props} forumSlug={editorForumSlug} />

  const proposal = parseProposalPath(pathname)
  if (proposal) return <PublicForumRoute api={props.api} demoInboxHref={props.demoInboxHref} {...proposal} />

  const forumSlug = parseForumPath(pathname)
  if (forumSlug) return <PublicForumRoute api={props.api} demoInboxHref={props.demoInboxHref} forumSlug={forumSlug} />

  return (
    <>
      <SiteHeader />
      <UnavailablePage title="Page unavailable" message="This page could not be opened. Check the address and try again." />
    </>
  )
}

export function ParticipantApp(props: ParticipantAppProps) {
  return (
    <>
      <ParticipantRoute {...props} />
      {props.demoInboxHref && (
        <footer className="shell site-footer">
          <a href={props.demoInboxHref}>Demo inbox</a>
        </footer>
      )}
    </>
  )
}
