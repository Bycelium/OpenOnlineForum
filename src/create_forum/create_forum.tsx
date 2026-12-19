import { useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { ForumIdentity } from '../domain/forum'
import { Icon } from '../shared/icon'

export function ForumPicker({ forums, currentForumId, forumHref, selectForum, openCreate }: {
  forums: readonly ForumIdentity[]
  currentForumId: string
  forumHref: (forumId: string) => string
  selectForum: (forumId: string) => void
  openCreate: () => void
}) {
  const menu = useRef<HTMLDetailsElement>(null)

  function close() {
    if (!menu.current) return
    menu.current.open = false
    menu.current.querySelector('summary')?.focus()
  }

  return <details className="forum-picker" name="forum-pickers" ref={menu}>
    <summary>Forums</summary>
    <div className="forum-picker-menu">
      {forums.map(forum => <a key={forum.id} href={forumHref(forum.id)} aria-current={forum.id === currentForumId ? 'true' : undefined}
        onClick={event => {
          if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
          event.preventDefault()
          close()
          selectForum(forum.id)
        }}>
        {forum.title}
        {forum.id === currentForumId && <Icon name="check" size={16} />}
      </a>)}
      <button className="forum-picker-create" type="button" aria-haspopup="dialog" onClick={() => { close(); openCreate() }}>Create a forum</button>
    </div>
  </details>
}

export function CreateForumForm({ create }: { create: (title: string, description: string) => Promise<void> }) {
  const note = useId()
  const submitting = useRef(false)
  const [pending, setPending] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) return
    const fields = new FormData(event.currentTarget)
    submitting.current = true
    setPending(true)
    try {
      await create(String(fields.get('title')), String(fields.get('description')))
    } finally {
      submitting.current = false
      setPending(false)
    }
  }

  return <form className="forum-form" aria-describedby={note} onSubmit={submit}>
    <p id={note}>The forum name and founding description are permanent.</p>
    <label>Forum name <input data-dialog-focus name="title" required maxLength={160} readOnly={pending} /></label>
    <label>Founding description (optional) <textarea name="description" rows={3} maxLength={500} readOnly={pending} /></label>
    <button className="forum-button primary" disabled={pending}>Create forum</button>
  </form>
}
