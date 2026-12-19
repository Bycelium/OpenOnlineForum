import type { Profile, Session } from '../open_forum/model'
import { Icon } from '../shared/icon'

export type InterestAction = (id: string, trigger?: HTMLElement) => void

export function InterestButton({ session, actor, toggle }: {
  session: Session
  actor: Profile | null
  toggle: InterestAction
}) {
  const count = session.interested.length
  if (actor?.id === session.ownerId) {
    return <span className="forum-interest" role="img" aria-label={`Your proposal, ${session.title}, ${count} interested`} title="Your proposal">
      <Icon name="bookmark" size={16} />
      <span>{count}</span>
    </span>
  }
  const interested = Boolean(actor && session.interested.includes(actor.id))
  const action = interested ? 'Remove from My agenda' : 'Add to My agenda'
  return (
    <button type="button" className="forum-interest" aria-pressed={interested}
      aria-label={`Interested in ${session.title}, ${count} interested`} title={`${action} · ${count} interested`}
      onClick={event => toggle(session.id, event.currentTarget)}>
      <Icon name="bookmark" size={16} />
      <span>{count}</span>
    </button>
  )
}
