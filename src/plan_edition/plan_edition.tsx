import { activeBooking, canBookProposal } from '../claim_slot/check_booking'
import type { Forum, Profile } from '../open_forum/model'
import type { ForumEvent } from '../view_programme/model'
import { isBookingOpen } from './edition_stage'

export function bookingInvitations(editions: ForumEvent[], forum: Forum, actor: Profile | null, now: number) {
  if (!actor) return []
  const proposals = forum.sessions.filter(session => session.ownerId === actor.id)
  return editions.filter(edition => isBookingOpen(edition, now) &&
    proposals.some(session => !activeBooking(edition, session.id, now) && canBookProposal(editions, edition, session.id, now) &&
      edition.published.slots.some(slot => slot.format === session.format && Date.parse(slot.end) > now)))
}

export function EditionInvites({ editions, labelEdition, open }: {
  editions: ForumEvent[]
  labelEdition: (edition: ForumEvent) => string
  open: (editionId: string) => void
}) {
  if (!editions.length) return null

  return (
    <details className="forum-picker forum-author-notices" name="forum-pickers">
      <summary>Booking invitations</summary>
      <div className="forum-picker-menu">
        {editions.map(edition => <button key={edition.id} type="button" onClick={event => {
          const picker = event.currentTarget.closest('details')
          if (picker) {
            picker.open = false
            picker.querySelector('summary')?.focus()
          }
          open(edition.id)
        }}>
          <span>{labelEdition(edition)}<small>Choose a slot</small></span>
        </button>)}
      </div>
    </details>
  )
}
