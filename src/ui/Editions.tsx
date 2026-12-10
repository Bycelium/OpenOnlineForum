import { useState } from 'react'
import type { FormEvent } from 'react'
import { bookingProblem } from '../core/actions'
import { canEnrollInEdition } from '../core/forumPlanning'
import type { Forum, ForumEvent, Profile, Session } from '../core/model'

interface SignupChoice {
  proposal: Session
  enrolled: boolean
}

function editionChoices(forum: Forum, edition: ForumEvent, actor: Profile | null): SignupChoice[] {
  if (!actor || edition.phase === 'live') return []
  const bookingOpen = edition.phase === 'booking' || edition.phase === 'extension'

  return forum.sessions.toReversed().flatMap(proposal => {
    if (proposal.ownerId !== actor.id || edition.bookings.some(booking => booking.sessionId === proposal.id)) return []
    const enrolled = edition.sessions.some(session => session.id === proposal.id)
    if (!enrolled && !canEnrollInEdition(forum, edition, proposal, actor.id)) return []
    if (!bookingOpen) return enrolled ? [] : [{ proposal, enrolled }]

    const withProposal = enrolled ? edition : { ...edition, sessions: [...edition.sessions, proposal] }
    const hasSlot = edition.published.slots.some(slot => slot.format === proposal.format &&
      !bookingProblem(withProposal, actor.id, proposal.id, slot.id))
    return hasSlot ? [{ proposal, enrolled }] : []
  })
}

export function EditionNotices({ editions, forum, actor, open }: {
  editions: ForumEvent[]
  forum: Forum
  actor: Profile | null
  open: (id: string) => void
}) {
  const actionable = editions.filter(edition => editionChoices(forum, edition, actor).length > 0)
  if (!actionable.length) return null

  return (
    <details className="forum-picker forum-author-notices" name="forum-pickers">
      <summary>Author notices ({actionable.length})</summary>
      <div className="forum-picker-menu">
        {actionable.map(edition => <button key={edition.id} type="button" aria-haspopup="dialog" onClick={event => {
          const picker = event.currentTarget.closest('details')
          if (picker) {
            picker.open = false
            picker.querySelector('summary')?.focus()
          }
          open(edition.id)
        }}>
          <span>{edition.title}<small>{edition.phase === 'booking' || edition.phase === 'extension'
            ? 'Published slots are open for booking'
            : 'Planning is open for proposals'}</small></span>
        </button>)}
      </div>
    </details>
  )
}

export function EditionSignup({ forum, edition, actor, proposalId, enroll, chooseSlot }: {
  forum: Forum
  edition: ForumEvent
  actor: Profile | null
  proposalId?: string
  enroll: (sessionId: string) => Promise<boolean>
  chooseSlot: (sessionId: string) => void
}) {
  const [selected, setSelected] = useState('')
  const [pending, setPending] = useState(false)
  const [confirmed, setConfirmed] = useState('')
  const requested = proposalId && forum.sessions.find(proposal => proposal.id === proposalId)
  const choices = proposalId
    ? requested && canEnrollInEdition(forum, edition, requested, actor?.id ?? null) ? [{ proposal: requested, enrolled: false }] : []
    : editionChoices(forum, edition, actor)
  const choice = choices.length === 1 ? choices[0] : choices.find(item => item.proposal.id === selected)
  const startBooking = !proposalId && (edition.phase === 'booking' || edition.phase === 'extension')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!choice) return
    setPending(true)
    try {
      if (!choice.enrolled && !await enroll(choice.proposal.id)) return
      if (startBooking) chooseSlot(choice.proposal.id)
      else setConfirmed(choice.proposal.title)
    } finally {
      setPending(false)
    }
  }

  if (confirmed) return <p role="status"><strong>{confirmed}</strong> has been added to {edition.title}.</p>
  if (!choices.length) return <p>No proposals are available for this edition.</p>

  return (
    <form className="forum-form" onSubmit={submit}>
      {!proposalId && <p>{startBooking ? 'Choose a proposal to find a published slot.' : 'Choose a proposal to include in this edition.'}</p>}
      {choices.length === 1 ? <p><strong>{choice?.proposal.title}</strong></p> :
        <label>Your proposal
          <select value={selected} onChange={event => setSelected(event.currentTarget.value)} required>
            <option value="">Select a proposal</option>
            {choices.map(({ proposal }) => <option key={proposal.id} value={proposal.id}>{proposal.title}</option>)}
          </select>
        </label>}
      <button className="forum-button primary" disabled={!choice || pending}>{startBooking ? 'Choose a slot' : 'Add to edition'}</button>
    </form>
  )
}

export function BacklogTarget({ waiting, target, plan }: { waiting: number; target: number; plan?: () => void }) {
  const ready = waiting >= target
  return (
    <div className="forum-backlog-target">
      <p><strong>{waiting} of {target} proposals for the next edition</strong>
        {ready && <span>Organizers can open planning.</span>}
      </p>
      {ready && plan && <button type="button" className="forum-button" aria-haspopup="dialog" onClick={plan}>Plan an edition</button>}
    </div>
  )
}

export function EditionManagement({ forum, waiting, plan, saveTarget }: {
  forum: Forum
  waiting: number
  plan: () => void
  saveTarget: (target: number) => Promise<boolean>
}) {
  const [pending, setPending] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const value = Number(new FormData(event.currentTarget).get('target'))
    setPending(true)
    try { await saveTarget(value) } finally { setPending(false) }
  }

  return (
    <section className="forum-edition-management" aria-labelledby="forum-editions-heading">
      <div>
        <h2 id="forum-editions-heading">Forum editions</h2>
        <p>{waiting} {waiting === 1 ? 'proposal is' : 'proposals are'} waiting for an edition.</p>
      </div>
      <button type="button" className="forum-button" aria-haspopup="dialog" onClick={plan}>Plan an edition</button>
      <form className="forum-edition-target" onSubmit={submit}>
        <label>Proposal target <input name="target" type="number" min="1" required defaultValue={forum.sessionTarget} /></label>
        <button className="forum-button" disabled={pending}>Save target</button>
      </form>
    </section>
  )
}

export function PlanEditionForm({ onCreate }: { onCreate: (title: string) => Promise<void> }) {
  const [pending, setPending] = useState(false)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const title = String(new FormData(event.currentTarget).get('title'))
    setPending(true)
    try { await onCreate(title) } finally { setPending(false) }
  }

  return (
    <form className="forum-form" onSubmit={submit}>
      <label>Edition name <input name="title" required maxLength={160} placeholder="e.g. Spring 2028 forum" /></label>
      <p>Authors can add their proposals once planning opens.</p>
      <button className="forum-button primary" disabled={pending}>Create edition</button>
    </form>
  )
}
