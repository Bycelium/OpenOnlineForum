import { useEffect, useState, type ReactNode } from 'react'
import { ForumBanner } from '../src/components/forum_banner.tsx'
import type { DemoInboxMessage } from './demo_newsletter_provider.ts'
import { confirmDemoUnsubscribe, loadDemoInbox, loadDemoUnsubscribe } from './forum_client.ts'
import { demoInboxPath } from './newsletter_paths.ts'
import './demo_newsletter.css'

function DemoNewsletterPage({ title, children, returnToInbox = false }: {
  title: string
  children: ReactNode
  returnToInbox?: boolean
}) {
  return (
    <>
      <header className="site-header">
        <div className="shell site-header-inner">
          <a className="brand" href="/">
            <span className="brand-icon" aria-hidden="true"><span /></span>
            Open Online Forums
          </a>
          {returnToInbox && <a href={demoInboxPath}>Demo inbox</a>}
        </div>
      </header>
      <main id="main-content">
        <ForumBanner title={title} heading />
        <div className="shell demo-newsletter">{children}</div>
      </main>
    </>
  )
}

type InboxState = { status: 'loading' | 'failed' } | { status: 'ready'; messages: DemoInboxMessage[] }

export function DemoInbox() {
  const [state, setState] = useState<InboxState>({ status: 'loading' })
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let active = true
    loadDemoInbox().then(
      messages => { if (active) setState({ status: 'ready', messages }) },
      () => { if (active) setState({ status: 'failed' }) },
    )
    return () => { active = false }
  }, [refresh])

  return (
    <DemoNewsletterPage title="Demo inbox">
      <div className="demo-inbox-intro">
        <p>Proposal emails appear here in the local demo.</p>
        <button className="button demo-inbox-refresh" type="button" disabled={state.status === 'loading'} onClick={() => {
          setState({ status: 'loading' })
          setRefresh(attempt => attempt + 1)
        }}>
          Refresh inbox
        </button>
      </div>
      {state.status === 'loading' && <p role="status">Opening proposal emails…</p>}
      {state.status === 'failed' && <p role="alert">The inbox could not be opened. Refresh the inbox to try again.</p>}
      {state.status === 'ready' && (state.messages.length > 0
        ? state.messages.map(message => <DemoEmail key={message.id} message={message} />)
        : <p className="demo-inbox-empty">No proposal emails yet.</p>)}
    </DemoNewsletterPage>
  )
}

function DemoEmail({ message }: { message: DemoInboxMessage }) {
  return (
    <article className="demo-email" aria-labelledby={`email-${message.id}`}>
      <h2 id={`email-${message.id}`}>New proposal in {message.forumName}</h2>
      <dl className="demo-email-sender">
        <dt>From</dt>
        <dd>Open Online Forums</dd>
      </dl>
      <p>@{message.authorHandle} published a talk proposal in {message.forumName}.</p>
      <a className="button button-primary demo-email-proposal" href={message.proposalPath}>{message.proposalTitle}</a>
      <footer className="demo-email-footer">
        <p>You received this email because this address is subscribed to {message.forumName}.</p>
        <a href={message.unsubscribePath}>Unsubscribe</a>
        <address>
          <a href="mailto:updates@example.org">updates@example.org</a><br />
          Open Online Forums Demo, 100 Example Avenue, Example City, EX 00000
        </address>
      </footer>
    </article>
  )
}

export function DemoUnsubscribe({ token }: { token: string }) {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof loadDemoUnsubscribe>>>()
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let active = true
    loadDemoUnsubscribe(token).then(
      value => { if (active) setInfo(value) },
      () => { if (active) setError('This unsubscribe link could not be opened. Open a recent proposal email and try its link.') },
    )
    return () => { active = false }
  }, [token])

  async function unsubscribe() {
    setSaving(true)
    setError('')
    try {
      setInfo(await confirmDemoUnsubscribe(token))
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Email preferences could not be saved. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <DemoNewsletterPage title={info ? `Unsubscribe from ${info.forumName}` : 'Unsubscribe from proposal emails'} returnToInbox>
      <meta name="referrer" content="no-referrer" />
      {!info && !error && <p role="status">Opening email preferences…</p>}
      {info?.unsubscribed && <p role="status">You are unsubscribed from {info.forumName}.</p>}
      {info && !info.unsubscribed && (
        <form onSubmit={event => {
          event.preventDefault()
          void unsubscribe()
        }}>
          <p>Stop proposal emails from {info.forumName} to this address.</p>
          <button className="button button-primary" type="submit" disabled={saving}>{saving ? 'Unsubscribing…' : 'Unsubscribe'}</button>
        </form>
      )}
      {error && <p className="form-problem demo-newsletter-problem" role="alert">{error}</p>}
    </DemoNewsletterPage>
  )
}
