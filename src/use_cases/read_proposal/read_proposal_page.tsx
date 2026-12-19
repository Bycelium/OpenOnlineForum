import { useEffect } from 'react'
import type { Forum } from '../../domain/forum.ts'
import { sessionFormatLabels, type SessionProposal } from '../../domain/session_proposal.ts'
import { proposalPath } from '../../paths.ts'
import { CopyProposalLink } from '../share_proposal/copy_proposal_link.tsx'
import './read_proposal_page.css'

export function ReadProposalPage({ forum, proposal }: { forum: Forum; proposal: SessionProposal }) {
  useEffect(() => {
    document.title = `${proposal.title} | Open Online Forum`
  }, [proposal.title])
  const href = new URL(proposalPath(forum.id, proposal.id), window.location.origin).href

  return (
    <main className="shell publication" id="main-content">
      <article aria-labelledby="proposal-title">
        <header className="proposal-header">
          <p className="proposal-format">{sessionFormatLabels[proposal.format]}</p>
          <h1 id="proposal-title">{proposal.title}</h1>
          <div className="proposal-details">
            <dl className="proposal-metadata">
              <div><dt>Forum</dt><dd>{forum.name}</dd></div>
              <div><dt>Author</dt><dd>@{proposal.author.handle}</dd></div>
            </dl>
            <CopyProposalLink href={href} />
          </div>
        </header>
        <div className="proposal-body">
          <section aria-labelledby="abstract-title">
            <h2 id="abstract-title">Abstract</h2>
            <p>{proposal.abstract}</p>
          </section>
          {proposal.speakerCredits && (
            <section aria-labelledby="speaker-credits-title">
              <h2 id="speaker-credits-title">Speaker credits</h2>
              <p>{proposal.speakerCredits}</p>
            </section>
          )}
        </div>
      </article>
    </main>
  )
}
