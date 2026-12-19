import { useState, type FormEvent } from 'react'
import { maxProposalAbstractLength, maxProposalTitleLength, type ProposeTalkInput } from './propose_talk.ts'

export function ProposeTalkForm({ publish }: { publish: (input: ProposeTalkInput) => Promise<void> }) {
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
      })
    } catch (error) {
      setProblem(error instanceof Error && error.message ? error.message : 'The proposal could not be published. Try again.')
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="forum-form" onSubmit={handleSubmit}>
      <label className="form-field">
        <span>Session title</span>
        <input name="title" required maxLength={maxProposalTitleLength} />
      </label>
      <label className="form-field">
        <span>Abstract</span>
        <textarea name="abstract" rows={5} required maxLength={maxProposalAbstractLength} />
      </label>
      <div className="form-actions">
        <button className="button button-primary" type="submit" disabled={pending}>
          {pending ? 'Publishing proposal…' : 'Publish proposal'}
        </button>
        {problem && <p className="form-problem" role="alert">{problem}</p>}
      </div>
    </form>
  )
}
