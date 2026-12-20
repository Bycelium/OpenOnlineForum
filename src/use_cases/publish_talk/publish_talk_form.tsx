import { useState, type FormEvent } from 'react'
import { TalkDetailsFields } from '../../components/talk_details_fields.tsx'
import { maxSessionAbstractLength, maxSessionTitleLength, type TalkInput } from '../../domain/talk.ts'

export function PublishTalkForm({ publish }: { publish: (input: TalkInput) => Promise<void> }) {
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return

    const fields = new FormData(event.currentTarget)
    setPending(true)
    setProblem('')
    try {
      await publish({
        title: String(fields.get('title') ?? ''),
        abstract: String(fields.get('abstract') ?? ''),
        estimatedDurationMinutes: Number(fields.get('estimatedDurationMinutes')),
        presentationLanguage: String(fields.get('presentationLanguage') ?? ''),
      })
    } catch (error) {
      setProblem(error instanceof Error && error.message ? error.message : 'The session could not be published. Try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="forum-form" onSubmit={handleSubmit}>
      <label className="form-field">
        <span>Session title</span>
        <input name="title" required maxLength={maxSessionTitleLength} />
      </label>
      <label className="form-field">
        <span>Abstract</span>
        <textarea name="abstract" rows={5} required maxLength={maxSessionAbstractLength} />
      </label>
      <TalkDetailsFields readOnly={pending} />
      <div className="form-actions">
        <button className="button button-primary" type="submit" disabled={pending}>
          {pending ? 'Publishing session…' : 'Publish session'}
        </button>
        {problem && <p className="form-problem" role="alert">{problem}</p>}
      </div>
    </form>
  )
}
