import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { Icon } from './icon'

export function Modal({ title, close, children, sessionFocus }: {
  title: string
  close: () => void
  children: ReactNode
  sessionFocus?: 'title' | 'comments' | 'compose'
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])
  useEffect(() => {
    const dialog = ref.current
    if (sessionFocus === 'comments') {
      const comments = dialog?.querySelector<HTMLElement>('[data-session-comments]')
      comments?.focus({ preventScroll: true })
      comments?.scrollIntoView({ block: 'start' })
    } else if (sessionFocus === 'title') {
      dialog?.querySelector<HTMLElement>('.forum-modal-head h2')?.focus({ preventScroll: true })
    } else {
      dialog?.querySelector<HTMLElement>('[data-dialog-focus]')?.focus()
    }
  }, [sessionFocus])

  function dismiss() {
    ref.current?.close()
    close()
  }

  return (
    <dialog ref={ref} className={sessionFocus ? 'forum-modal session-modal' : 'forum-modal'} aria-labelledby={heading} onCancel={event => {
      event.preventDefault()
      dismiss()
    }}>
      <header className="forum-modal-head">
        <h2 id={heading} tabIndex={-1}>{title}</h2>
        <button className="forum-icon-button" aria-label="Close dialog" type="button" onClick={dismiss}><Icon name="close" /></button>
      </header>
      {children}
    </dialog>
  )
}
