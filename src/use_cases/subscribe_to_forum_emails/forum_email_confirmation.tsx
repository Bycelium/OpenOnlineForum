import { useEffect, useState } from 'react'
import { loadForumEmailAction, type ForumEmailAction } from '../../../client/forum_client.ts'
import { SiteHeader } from '../../app/site_header.tsx'
import { ForumBanner } from '../../components/forum_banner.tsx'
import './forum_email_confirmation.css'

const labels = {
  unsubscribe: {
    title: 'Unsubscribe from',
    button: 'Unsubscribe',
    saving: 'Unsubscribing…',
    detail: (forum: string) => `Stop forum emails from ${forum} to this address.`,
    success: (forum: string) => `You are unsubscribed from ${forum}.`,
    unavailable: 'This unsubscribe link could not be opened. Open a recent forum email and try its link.',
  },
  rejoin: {
    title: 'Rejoin',
    button: 'Confirm rejoin',
    saving: 'Confirming…',
    detail: (forum: string) => `Receive emails when ${forum} has new sessions.`,
    success: (forum: string) => `You are subscribed to ${forum}.`,
    unavailable: 'This rejoin link could not be opened. Request a new link from the forum’s email signup.',
  },
}

export function ForumEmailConfirmation({ action, token }: { action: ForumEmailAction; token: string }) {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof loadForumEmailAction>>>()
  const [problem, setProblem] = useState('')
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const copy = labels[action]

  useEffect(() => {
    let active = true
    loadForumEmailAction(action, token).then(
      preview => { if (active) setInfo(preview) },
      () => { if (active) setProblem(copy.unavailable) },
    )
    return () => { active = false }
  }, [action, token, copy])

  async function confirm() {
    setSaving(true)
    setProblem('')
    try {
      await loadForumEmailAction(action, token, 'POST')
      setSaved(true)
    } catch (error) {
      if (error instanceof Error && error.cause === 404) {
        setInfo(undefined)
        setProblem(copy.unavailable)
      } else {
        setProblem('Email preferences could not be saved. Try again.')
      }
    } finally {
      setSaving(false)
    }
  }

  const complete = saved || info?.unsubscribed
  return (
    <>
      <meta name="referrer" content="no-referrer" />
      <SiteHeader />
      <main id="main-content">
        <ForumBanner title={`${copy.title} ${info?.forumName ?? 'forum emails'}`} heading />
        <div className="shell forum-email-confirmation">
          {!info && !problem && <p role="status">Opening email preferences…</p>}
          {info && (complete ? <p role="status">{copy.success(info.forumName)}</p> : (
            <form onSubmit={event => {
              event.preventDefault()
              void confirm()
            }}>
              <p>{copy.detail(info.forumName)}</p>
              <button className="button button-primary" type="submit" disabled={saving}>{saving ? copy.saving : copy.button}</button>
            </form>
          ))}
          {problem && <p className="form-problem forum-email-confirmation-problem" role="alert">{problem}</p>}
        </div>
      </main>
    </>
  )
}
