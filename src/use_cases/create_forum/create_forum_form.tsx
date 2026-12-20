import { useId, useRef, useState, type FormEvent } from 'react'
import { forumPath } from '../../app/paths.ts'
import type { ForumView } from '../../ports/queries/forum_queries.ts'
import { maxForumNameLength, maxForumDescriptionLength, type CreateForumInput, type CreateForumResult } from './create_forum.ts'
import './create_forum_form.css'

type PendingAction = 'review' | 'create'

export function CreateForumForm({ findForumByName, create }: {
  findForumByName: (name: string) => Promise<ForumView | null>
  create: (input: CreateForumInput) => Promise<CreateForumResult>
}) {
  const titleId = useId()
  const warningId = useId()
  const conflictId = useId()
  const dialog = useRef<HTMLDialogElement>(null)
  const nameField = useRef<HTMLInputElement>(null)
  const reviewButton = useRef<HTMLButtonElement>(null)
  const request = useRef<PendingAction | null>(null)
  const restoreNameFocus = useRef(false)
  const [draft, setDraft] = useState<CreateForumInput | null>(null)
  const [pending, setPending] = useState<PendingAction | null>(null)
  const [existingForum, setExistingForum] = useState<ForumView | null>(null)
  const [reviewProblem, setReviewProblem] = useState('')
  const [creationProblem, setCreationProblem] = useState('')
  const checking = pending === 'review'
  const creating = pending === 'create'

  async function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (request.current) return

    const fields = new FormData(event.currentTarget)
    const name = String(fields.get('name') ?? '').trim()
    if (!name) {
      nameField.current?.setCustomValidity('Enter a forum name.')
      nameField.current?.reportValidity()
      return
    }

    const description = String(fields.get('description') ?? '').trim()
    request.current = 'review'
    setPending('review')
    setExistingForum(null)
    setReviewProblem('')
    setCreationProblem('')
    try {
      const forum = await findForumByName(name)
      if (forum) {
        setExistingForum(forum)
        nameField.current?.focus()
        return
      }

      setDraft(description ? { name, description } : { name })
      dialog.current?.showModal()
    } catch (error) {
      setReviewProblem(error instanceof Error && error.message ? error.message : 'The forum name could not be checked. Try again.')
    } finally {
      request.current = null
      setPending(null)
    }
  }

  async function confirm() {
    if (!draft || request.current) return
    request.current = 'create'
    setPending('create')
    setCreationProblem('')
    try {
      const result = await create(draft)
      if (result.ok) {
        dialog.current?.close()
      } else if (result.error === 'name_taken') {
        setExistingForum(result.forum)
        restoreNameFocus.current = true
        dialog.current?.close()
      } else {
        setCreationProblem(result.message)
      }
    } catch (error) {
      setCreationProblem(error instanceof Error && error.message ? error.message : 'The forum could not be created. Try again.')
    } finally {
      request.current = null
      setPending(null)
    }
  }

  return (
    <>
      <form className="forum-form" onSubmit={review}>
        <label className="form-field">
          <span>Forum name</span>
          <input
            ref={nameField}
            name="name"
            required
            maxLength={maxForumNameLength}
            readOnly={checking}
            aria-invalid={existingForum ? true : undefined}
            aria-describedby={existingForum ? conflictId : undefined}
            onInput={event => {
              event.currentTarget.setCustomValidity('')
              setExistingForum(null)
            }}
          />
        </label>
        {existingForum && (
          <p id={conflictId} className="form-problem create-forum-conflict" role="alert">
            A forum with this name already exists. Open <a href={forumPath(existingForum.slug)}>{existingForum.name}</a> or choose a different name.
          </p>
        )}
        <label className="form-field">
          <span>Founding description <span className="optional">(optional)</span></span>
          <textarea name="description" rows={4} maxLength={maxForumDescriptionLength} readOnly={checking} />
        </label>
        <div className="form-actions">
          <button ref={reviewButton} className="button button-primary" type="submit" aria-disabled={checking}>
            {checking ? 'Checking forum name…' : 'Create forum'}
          </button>
          {reviewProblem && <p className="form-problem" role="alert">{reviewProblem}</p>}
        </div>
      </form>

      <dialog
        ref={dialog}
        className="create-forum-dialog"
        aria-labelledby={titleId}
        aria-describedby={warningId}
        onCancel={event => {
          if (request.current === 'create') event.preventDefault()
        }}
        onClose={() => {
          const target = restoreNameFocus.current ? nameField.current : reviewButton.current
          target?.focus()
          restoreNameFocus.current = false
        }}
      >
        <h2 id={titleId}>Create this forum?</h2>
        <p id={warningId}>The forum name and founding description are permanent.</p>
        <dl>
          <dt>Forum name</dt>
          <dd>{draft?.name}</dd>
          <dt>Founding description</dt>
          <dd>{draft?.description ?? 'The founding description will stay blank.'}</dd>
        </dl>
        {creationProblem && <p className="form-problem" role="alert">{creationProblem}</p>}
        <div className="create-forum-dialog-actions">
          <button
            className="button create-forum-back"
            type="button"
            disabled={creating}
            onClick={() => dialog.current?.close()}
          >
            Go back
          </button>
          <button className="button button-primary" type="button" disabled={creating} onClick={confirm}>
            {creating ? 'Creating forum…' : 'Create forum'}
          </button>
        </div>
      </dialog>
    </>
  )
}
