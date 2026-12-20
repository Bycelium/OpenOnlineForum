import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react'
import { parseProposalPath } from '../../app/paths.ts'
import { AddListRow } from '../../components/add_list_row.tsx'
import type { ForumView } from '../../ports/queries/forum_queries.ts'
import type { ProposalDetails, ProposalSummary } from '../../ports/queries/proposal_queries.ts'
import { ShareProposalLink } from '../share_proposal/share_proposal_link.tsx'
import './read_proposal_page.css'

type LinkedProposal = ProposalSummary & { href: string }

interface ReadProposalPageProps {
  forum: ForumView
  proposals: readonly LinkedProposal[]
  initialProposalSlug?: string
  loadProposal: (proposalId: string) => Promise<ProposalDetails>
  proposeHref: string
  forumHref: string
  forumHeader: ReactNode
  onProposalPathChange: (pathname: string) => void
}

type ProposalLoadState = { state: 'loading' | 'failed' } | { state: 'ready'; proposal: ProposalDetails }

const publicationDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
})

function PublicationDate({ publishedAt }: { publishedAt: string }) {
  return <time className="proposal-date" dateTime={publishedAt}>{publicationDate.format(new Date(publishedAt))}</time>
}

function TalkLabel() {
  return <span className="proposal-format">Talk</span>
}

function CollapsedProposal({ summary, open }: {
  summary: LinkedProposal
  open: (event: MouseEvent<HTMLAnchorElement>, proposalSlug: string) => void
}) {
  const id = `proposal-summary-${summary.id}`
  const titleId = `${id}-title`
  const metadataId = `${id}-metadata`

  return (
    <a
      className="list-row-link proposal-summary"
      id={id}
      href={summary.href}
      aria-labelledby={titleId}
      aria-describedby={metadataId}
      onClick={event => open(event, summary.slug)}
    >
      <span className="proposal-summary-title" id={titleId}>{summary.title}</span>
      <span className="proposal-summary-meta" id={metadataId}>
        <TalkLabel />
        <span className="proposal-summary-author">@{summary.author.handle}</span>
        <PublicationDate publishedAt={summary.publishedAt} />
      </span>
    </a>
  )
}

function ExpandedProposal({ summary, loadProposal, forumHref, collapse }: {
  summary: LinkedProposal
  loadProposal: ReadProposalPageProps['loadProposal']
  forumHref: string
  collapse: (event: MouseEvent<HTMLAnchorElement>) => void
}) {
  const post = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const openingScroll = useRef<number | null>(null)
  const [details, setDetails] = useState<ProposalLoadState>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let active = true
    loadProposal(summary.id).then(
      proposal => { if (active) setDetails({ state: 'ready', proposal }) },
      () => { if (active) setDetails({ state: 'failed' }) },
    )
    return () => { active = false }
  }, [summary.id, loadProposal, attempt])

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

  function retry() {
    heading.current?.focus({ preventScroll: true })
    setDetails({ state: 'loading' })
    setAttempt(count => count + 1)
  }

  const proposal = details.state === 'ready' ? details.proposal : summary

  return (
    <article className="proposal-post" aria-labelledby="proposal-title" ref={post}>
      <header>
        <div className="proposal-title-row">
          <h1 id="proposal-title" ref={heading} tabIndex={-1}>{proposal.title}</h1>
          <div className="proposal-actions">
            <ShareProposalLink href={new URL(summary.href, window.location.origin).href} />
            <a
              className="button proposal-icon-button"
              href={forumHref}
              aria-label="Collapse proposal"
              title="Collapse proposal"
              onClick={collapse}
            >
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="m6 15 6-6 6 6" />
              </svg>
            </a>
          </div>
        </div>
        <div className="proposal-byline">
          <TalkLabel />
          <p>Proposed by <strong>@{proposal.author.handle}</strong></p>
          <PublicationDate publishedAt={proposal.publishedAt} />
        </div>
      </header>
      {details.state === 'loading' && <p className="proposal-status" role="status">Opening the proposal…</p>}
      {details.state === 'failed' && (
        <div className="proposal-load-error">
          <p className="proposal-status" role="alert">This proposal could not be opened.</p>
          <button className="button button-primary" type="button" onClick={retry}>Try again</button>
        </div>
      )}
      {details.state === 'ready' && <p className="proposal-abstract">{details.proposal.abstract}</p>}
    </article>
  )
}

export function ReadProposalPage({ forum, proposals, initialProposalSlug, loadProposal, proposeHref, forumHref, forumHeader, onProposalPathChange }: ReadProposalPageProps) {
  const [openSlug, setOpenSlug] = useState(initialProposalSlug)
  const [oldestFirst, setOldestFirst] = useState(false)
  const collapseTarget = useRef<{ proposalId: string; top: number } | null>(null)
  const openProposal = proposals.find(proposal => proposal.slug === openSlug)
  const unavailable = openSlug !== undefined && openProposal === undefined
  const pageTitle = openProposal?.title ?? (unavailable ? 'Proposal unavailable' : forum.name)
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
      const path = parseProposalPath(pathname)
      setOpenSlug(path?.forumSlug === forum.slug ? path.proposalSlug : undefined)
      onProposalPathChange(pathname)
    }

    window.addEventListener('popstate', readHistory)
    return () => {
      history.scrollRestoration = previousRestoration
      window.removeEventListener('popstate', readHistory)
    }
  }, [forum.slug, onProposalPathChange])

  useLayoutEffect(() => {
    const target = collapseTarget.current
    if (!target) return
    collapseTarget.current = null

    const link = document.getElementById(`proposal-summary-${target.proposalId}`)
    const row = link?.closest('li')
    if (!row || !link) return

    link.focus({ preventScroll: true })
    const { top, height } = row.getBoundingClientRect()
    const visibleTop = Math.max(0, Math.min(target.top, window.innerHeight - height))
    window.scrollBy(0, top - visibleTop)
  }, [openSlug])

  function navigate(event: MouseEvent<HTMLAnchorElement>, proposalSlug?: string) {
    if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return

    event.preventDefault()
    if (!proposalSlug && openProposal) {
      const row = event.currentTarget.closest('li')
      if (row) collapseTarget.current = { proposalId: openProposal.id, top: row.getBoundingClientRect().top }
    }

    window.history.pushState(null, '', event.currentTarget.href)
    setOpenSlug(proposalSlug)
    onProposalPathChange(window.location.pathname)
  }

  const orderedProposals = oldestFirst ? proposals.toReversed() : proposals

  return (
    <main id="main-content">
      {forumHeader}
      <div className="shell proposal-content">
        {unavailable && (
          <div className="proposal-unavailable">
            <h1>Proposal unavailable</h1>
            <p role="alert">This proposal could not be opened. If you received this link, ask the sender to share it again.</p>
          </div>
        )}
        <section aria-labelledby="forum-sessions-title">
          <header className="proposal-list-heading">
            <ListHeading id="forum-sessions-title">Sessions</ListHeading>
            {proposals.length > 1 && (
              <button
                type="button"
                className="proposal-date-sort"
                aria-label={`Date, ${oldestFirst ? 'oldest' : 'newest'} first`}
                onClick={() => setOldestFirst(current => !current)}
              >
                Date <span aria-hidden="true">{oldestFirst ? '↑' : '↓'}</span>
              </button>
            )}
          </header>
          <ul className="proposal-list" role="list">
            {orderedProposals.map(summary => (
              <li key={summary.id}>
                {openSlug === summary.slug
                  ? <ExpandedProposal summary={summary} loadProposal={loadProposal} forumHref={forumHref} collapse={navigate} />
                  : <CollapsedProposal summary={summary} open={navigate} />}
              </li>
            ))}
            <AddListRow href={proposeHref} label="Propose a session" />
          </ul>
        </section>
      </div>
    </main>
  )
}
