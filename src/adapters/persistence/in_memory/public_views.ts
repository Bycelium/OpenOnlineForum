import type { Forum } from '../../../domain/forum.ts'
import type { Session } from '../../../domain/session.ts'
import type { ForumView } from '../../../ports/queries/forum_queries.ts'
import type { SessionDetails, SessionSummary } from '../../../ports/queries/session_queries.ts'

export function forumView({ id, slug, name, description, createdBy }: Forum): ForumView {
  return {
    id,
    slug,
    name,
    ...(description === undefined ? {} : { description }),
    createdBy: { did: createdBy.did, handle: createdBy.handle },
  }
}

function sessionSummary({ id, slug, title, format, author, publishedAt }: Session): SessionSummary {
  return { id, slug, title, format, author: { did: author.did, handle: author.handle }, publishedAt }
}

export function sessionDetails(session: Session): SessionDetails {
  const { forumId, abstract, estimatedDurationMinutes, presentationLanguage, editedAt } = session
  return {
    ...sessionSummary(session), forumId, abstract, estimatedDurationMinutes, presentationLanguage,
    ...(editedAt === undefined ? {} : { editedAt }),
  }
}

export function sessionSummaries(sessionsInPublicationOrder: readonly Session[]): readonly SessionSummary[] {
  return sessionsInPublicationOrder
    .toReversed()
    .sort((left, right) => Date.parse(right.publishedAt) - Date.parse(left.publishedAt))
    .map(sessionSummary)
}
