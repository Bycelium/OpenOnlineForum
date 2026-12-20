import { useState, type FormEvent, type ReactNode } from 'react'
import { TalkDetailsFields } from '../../components/talk_details_fields.tsx'
import { maxSessionAbstractLength, maxSessionTitleLength, type TalkInput } from '../../domain/talk.ts'
import './edit_talk_form.css'

interface EditTalkFormProps {
  initial: TalkInput
  save: (input: TalkInput) => Promise<void>
  cancel: () => void
  children: ReactNode
}

export function EditTalkForm({ initial, save, cancel, children }: EditTalkFormProps) {
  const [title, setTitle] = useState(initial.title)
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const fields = new FormData(event.currentTarget)
    setPending(true)
    setProblem('')
    try {
      await save({
        title,
        abstract: String(fields.get('abstract') ?? ''),
        estimatedDurationMinutes: Number(fields.get('estimatedDurationMinutes')),
        presentationLanguage: String(fields.get('presentationLanguage') ?? ''),
      })
    } catch (error) {
      setProblem(error instanceof Error && error.message ? error.message : 'The session could not be saved. Try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <form onSubmit={submit}>
      <textarea
        className="session-title edit-talk-title"
        aria-label="Session title"
        placeholder="Session title"
        rows={1}
        required
        maxLength={maxSessionTitleLength}
        autoFocus
        readOnly={pending}
        value={title}
        onChange={event => setTitle(event.currentTarget.value.replace(/[\r\n]+/g, ' '))}
        onKeyDown={event => {
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault()
            event.currentTarget.form?.requestSubmit()
          }
        }}
      />
      {children}
      <div className="edit-talk-content">
        <textarea
          className="edit-talk-abstract"
          name="abstract"
          aria-label="Abstract"
          placeholder="Abstract"
          rows={4}
          required
          maxLength={maxSessionAbstractLength}
          defaultValue={initial.abstract}
          readOnly={pending}
        />
        <TalkDetailsFields initial={initial} readOnly={pending} />
        {problem && <p className="form-problem edit-talk-problem" role="alert">{problem}</p>}
        <div className="edit-talk-actions">
          <button className="button button-primary edit-talk-save" type="submit" disabled={pending}>
            {pending ? 'Saving changes…' : 'Save changes'}
          </button>
          <button className="button edit-talk-cancel" type="button" onClick={cancel} disabled={pending}>Cancel</button>
        </div>
      </div>
    </form>
  )
}
