import { useId, useLayoutEffect, useRef, useState, type FormEvent, type ToggleEvent } from 'react'
import { emailPrivacyPath } from '../../app/paths.ts'
import { ForumBanner } from '../../components/forum_banner.tsx'
import type { ForumView } from '../../ports/queries/forum_queries.ts'
import './subscribe_to_forum_emails.css'

function positionPopover(panel: HTMLDivElement, trigger: HTMLButtonElement) {
  if (!panel.matches(':popover-open')) return

  const viewport = window.visualViewport
  const viewportLeft = viewport?.offsetLeft ?? 0
  const viewportTop = viewport?.offsetTop ?? 0
  const viewportWidth = viewport?.width ?? document.documentElement.clientWidth
  const viewportHeight = viewport?.height ?? window.innerHeight
  const gutter = 16
  const gap = 8
  const anchor = trigger.getBoundingClientRect()
  // On narrow screens the panel lines up with the trigger, which sits inside the banner's padding.
  const narrow = window.matchMedia('(max-width: 38rem)').matches
  const inset = narrow ? Math.max(gutter, anchor.left - viewportLeft) : gutter
  panel.style.maxWidth = `${Math.max(0, viewportWidth - 2 * inset)}px`
  panel.style.maxHeight = `${Math.max(0, viewportHeight - 2 * gutter)}px`

  const { width, height } = panel.getBoundingClientRect()
  const minLeft = viewportLeft + gutter
  const maxLeft = viewportLeft + viewportWidth - gutter - width
  const minTop = viewportTop + gutter
  const maxTop = viewportTop + viewportHeight - gutter - height
  const alignedLeft = narrow ? viewportLeft + inset : anchor.right - width
  panel.style.right = 'auto'
  panel.style.left = `${Math.max(minLeft, Math.min(alignedLeft, maxLeft))}px`
  panel.style.top = `${Math.max(minTop, Math.min(anchor.bottom + gap, maxTop))}px`
}

export function SubscribeToForumEmails({ forum, subscribe }: {
  forum: ForumView
  subscribe: (forumId: string, email: string) => Promise<void>
}) {
  const panelId = useId()
  const titleId = useId()
  const detailsId = useId()
  const errorId = useId()
  const action = useRef<HTMLButtonElement>(null)
  const popover = useRef<HTMLDivElement>(null)
  const field = useRef<HTMLInputElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const presentation = useRef(0)
  const [openPresentation, setOpenPresentation] = useState<number | null>(null)
  const open = openPresentation !== null
  const [email, setEmail] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState('')
  const [invalid, setInvalid] = useState(false)

  useLayoutEffect(() => {
    const panel = popover.current
    const trigger = action.current
    if (!open || !panel || !trigger) return

    const move = () => positionPopover(panel, trigger)
    const viewport = window.visualViewport
    const resize = new ResizeObserver(move)
    move()
    resize.observe(panel)
    resize.observe(trigger)
    window.addEventListener('resize', move)
    window.addEventListener('scroll', move, { passive: true })
    viewport?.addEventListener('resize', move)
    viewport?.addEventListener('scroll', move, { passive: true })
    return () => {
      resize.disconnect()
      window.removeEventListener('resize', move)
      window.removeEventListener('scroll', move)
      viewport?.removeEventListener('resize', move)
      viewport?.removeEventListener('scroll', move)
    }
  }, [open])

  useLayoutEffect(() => {
    if (openPresentation === null || !popover.current?.matches(':popover-open')) return
    if (submitted) heading.current?.focus({ preventScroll: true })
    else field.current?.focus({ preventScroll: true })
  }, [openPresentation, submitted])

  function beforeToggle(event: ToggleEvent<HTMLDivElement>) {
    if (event.newState !== 'closed') return
    // A close and reopen can share one toggle event. Reset at the actual close.
    presentation.current += 1
    setEmail('')
    setSubmitted(false)
    setProblem('')
    setInvalid(false)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    setProblem('')
    setInvalid(false)

    if (!field.current?.validity.valid) {
      setProblem('Enter a valid email address.')
      setInvalid(true)
      field.current?.focus({ preventScroll: true })
      return
    }

    const address = email.trim()
    const form = event.currentTarget
    const requestPresentation = presentation.current
    setPending(true)
    try {
      await subscribe(forum.id, address)
      if (presentation.current === requestPresentation) setSubmitted(true)
    } catch (error) {
      if (presentation.current !== requestPresentation) return
      if (error instanceof Error && error.cause === 400) {
        setProblem('Enter a valid email address.')
        setInvalid(true)
        if (form.contains(document.activeElement)) field.current?.focus({ preventScroll: true })
      } else if (error instanceof Error && error.cause === 429) {
        setProblem('Too many email requests. Try again later.')
      } else {
        setProblem('We could not save your subscription. Try again.')
      }
    } finally {
      setPending(false)
    }
  }

  const fieldDescription = [detailsId, problem && errorId].filter(Boolean).join(' ')

  return (
    <ForumBanner
      title={forum.name}
      description={forum.description}
      slug={forum.slug}
      actions={
        <>
          <button
            className="button banner-button"
            type="button"
            aria-expanded={open}
            aria-haspopup="dialog"
            aria-controls={panelId}
            popoverTarget={panelId}
            ref={action}
            onClick={() => {
              if (!popover.current?.matches(':popover-open')) action.current?.focus({ preventScroll: true })
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="5" width="18" height="14" rx="2" />
              <path d="m4 7 8 6 8-6" />
            </svg>
            Notify me by email
          </button>
          <div
            className="forum-subscription"
            id={panelId}
            role="dialog"
            aria-labelledby={titleId}
            popover="auto"
            ref={popover}
            onBeforeToggle={beforeToggle}
            onToggle={event => setOpenPresentation(event.newState === 'open' ? presentation.current : null)}
          >
            <header className="forum-subscription-heading">
              <h2 id={titleId} ref={heading} tabIndex={-1}>Forum updates</h2>
              <button
                className="button forum-subscription-close"
                type="button"
                aria-label="Close forum updates"
                popoverTarget={panelId}
                popoverTargetAction="hide"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
                  <path d="m6 6 12 12m0-12L6 18" />
                </svg>
              </button>
            </header>
            <p className="forum-subscription-success" role="status">
              {open && submitted && (
                <>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <circle cx="12" cy="12" r="9" />
                    <path d="m8.5 12 2.5 2.5 4.5-5" />
                  </svg>
                  <span>Email request received for <strong>{forum.name}</strong>. If you need to confirm, check your email.</span>
                </>
              )}
            </p>
            {open && !submitted && (
              <form className="forum-subscription-form" aria-labelledby={titleId} onSubmit={submit} noValidate>
                <p id={detailsId}>We’ll email you when <strong>{forum.name}</strong> has new sessions, at most once a day.</p>
                <label className="form-field">
                  Email address
                  <input
                    ref={field}
                    name="email"
                    type="email"
                    autoComplete="email"
                    aria-describedby={fieldDescription}
                    aria-invalid={invalid || undefined}
                    maxLength={254}
                    required
                    readOnly={pending}
                    value={email}
                    onChange={event => setEmail(event.target.value)}
                  />
                </label>
                {problem && <p className="form-problem" id={errorId} role="alert">{problem}</p>}
                <button className="button button-primary" type="submit" aria-disabled={pending}>
                  {pending ? 'Subscribing…' : 'Subscribe'}
                </button>
                <div className="forum-subscription-footer">
                  <span>Unsubscribe anytime.</span>
                  <a href={emailPrivacyPath} target="_blank" rel="noopener" aria-description="Opens in a new tab">Privacy information</a>
                </div>
              </form>
            )}
          </div>
        </>
      }
    />
  )
}
