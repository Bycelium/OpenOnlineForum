import type { MouseEvent } from 'react'
import { forumPath } from '../../app/paths.ts'
import { AddListRow } from '../../components/add_list_row.tsx'
import { ForumBanner } from '../../components/forum_banner.tsx'
import { ForumDirectorySkeleton } from '../../components/public_loading.tsx'
import type { ForumView } from '../../ports/queries/forum_queries.ts'
import './browse_forums_page.css'

export function BrowseForumsPage({ forums, createForumHref, onOpenForum, loading, showSkeleton, retry }: {
  forums?: readonly ForumView[]
  createForumHref: string
  onOpenForum: (event: MouseEvent<HTMLAnchorElement>, forum: ForumView) => void
  loading: boolean
  showSkeleton: boolean
  retry?: () => void
}) {
  return (
    <main id="main-content" tabIndex={-1}>
      <ForumBanner title="Forums" heading />
      {loading && <p className="visually-hidden" role="status">Loading forums…</p>}
      <div className="shell forum-directory-content" aria-busy={loading}>
        {retry && (
          <>
            <p role="alert">The forum directory could not be loaded.</p>
            <button className="button button-primary" type="button" onClick={retry}>Try again</button>
          </>
        )}
        {showSkeleton && <ForumDirectorySkeleton />}
        {forums && (
          <ul className="forum-directory-list" role="list">
            {forums.map(forum => {
              const titleId = `forum-name-${forum.id}`
              const descriptionId = forum.description ? `forum-description-${forum.id}` : undefined
              return (
                <li key={forum.id}>
                  <a
                    className="list-row-link forum-directory-row"
                    id={`forum-link-${forum.id}`}
                    href={forumPath(forum.slug)}
                    aria-labelledby={titleId}
                    aria-describedby={descriptionId}
                    onClick={event => onOpenForum(event, forum)}
                  >
                    <div>
                      <span className="forum-directory-row-title" id={titleId}>{forum.name}</span>
                      {forum.description && <p id={descriptionId}>{forum.description}</p>}
                    </div>
                    <span className="forum-directory-chevron" aria-hidden="true" />
                  </a>
                </li>
              )
            })}
            <AddListRow href={createForumHref} label="Create a forum" />
          </ul>
        )}
      </div>
    </main>
  )
}
