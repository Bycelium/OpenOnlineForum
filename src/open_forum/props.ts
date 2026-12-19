import type { Command } from './data'
import type { ForumEvent } from '../view_programme/model'
import type { Profile } from './model'

export interface ForumPanelProps {
  event: ForumEvent
  profiles: Profile[]
  actor: Profile | null
  dispatch: (command: Command) => Promise<boolean>
  zone: string
}
