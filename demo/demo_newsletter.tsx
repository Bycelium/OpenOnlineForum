import { useEffect, useState } from 'react'
import { ForumBanner } from '../src/components/forum_banner.tsx'
import { confirmDemoUnsubscribe, loadDemoUnsubscribe } from './forum_client.ts'
import './demo_newsletter.css'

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
    <>
      <meta name="referrer" content="no-referrer" />
      <header className="site-header">
        <div className="shell site-header-inner">
          <a className="brand" href="/">
            <span className="brand-icon" aria-hidden="true"><span /></span>
            Open Online Forums
          </a>
        </div>
      </header>
      <main id="main-content">
        <ForumBanner title={info ? `Unsubscribe from ${info.forumName}` : 'Unsubscribe from proposal emails'} heading />
        <div className="shell demo-newsletter">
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
        </div>
      </main>
    </>
  )
}
