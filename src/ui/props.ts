import type { Command, ForumEvent, Profile } from '../core/model'

export interface ForumPanelProps {
  event: ForumEvent
  profiles: Profile[]
  actor: Profile | null
  dispatch: (command: Command) => Promise<boolean>
  zone: string
}
