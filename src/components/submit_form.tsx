import { useState, type FormEvent, type ReactNode } from 'react'

export function SubmitForm({ children, submit, action, pendingAction, failure }: {
  children?: ReactNode
  submit: (fields: FormData) => Promise<void>
  action: string
  pendingAction: string
  failure: string
}) {
  const [pending, setPending] = useState(false)
  const [problem, setProblem] = useState('')

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    setPending(true)
    setProblem('')
    try {
      await submit(fields)
    } catch (error) {
      setProblem(error instanceof Error && error.message ? error.message : failure)
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="forum-form" onSubmit={handleSubmit}>
      {children}
      <div className="form-actions">
        <button className="button button-primary" disabled={pending}>{pending ? pendingAction : action}</button>
        {problem && <p className="form-problem" role="alert">{problem}</p>}
      </div>
    </form>
  )
}
