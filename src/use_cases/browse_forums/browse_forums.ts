import type { Forum } from '../../domain/forum.ts'
import type { ForumRepository } from '../../ports/forum_repository.ts'

export function browseForums(repository: ForumRepository): Promise<readonly Forum[]> {
  return repository.listForums()
}
