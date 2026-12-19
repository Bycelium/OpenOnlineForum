import { useState } from 'react'
import type { ForumEvent, SlotRequestChoice } from '../view_programme/model'
import type { Profile } from '../open_forum/model'
import { isBookingOpen } from '../plan_edition/edition_stage'

const labels: Record<SlotRequestChoice, string> = { time: 'More time', rooms: 'More parallel rooms' }

export function SlotRequest({ event, actor, now, sessionId, vote }: {
  event: ForumEvent
  actor: Profile | null
  now: number
  sessionId?: string
  vote: (choice: SlotRequestChoice | null) => Promise<boolean>
}) {
  const [pending, setPending] = useState(false)
  const previous = event.slotRequests?.find(request => request.personId === actor?.id)
  const selected = previous?.sessionId === sessionId ? previous?.choice : undefined

  async function choose(choice: SlotRequestChoice | null) {
    setPending(true)
    try { await vote(choice) } finally { setPending(false) }
  }

  if (!isBookingOpen(event, now)) return <p>Slot requests are closed.</p>

  return (
    <div className="forum-form">
      <p>Your request helps organizers decide how to add capacity to this edition.</p>
      <div className="forum-form-actions" role="group" aria-label="Preferred additional capacity">
        {Object.entries(labels).map(([value, label]) => <button key={value} type="button" className="forum-button"
          aria-pressed={value === selected} disabled={pending} onClick={() => void choose(value as SlotRequestChoice)}>{label}</button>)}
      </div>
      {previous && <p role="status" className="forum-request-status">Request recorded · {labels[previous.choice]}
        <button type="button" className="session-thread-jump" disabled={pending} onClick={() => void choose(null)}>Remove request</button>
      </p>}
    </div>
  )
}
