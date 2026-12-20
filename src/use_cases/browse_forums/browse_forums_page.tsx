import { forumPath } from '../../app/paths.ts'
import { AddListRow } from '../../components/add_list_row.tsx'
import { ForumBanner } from '../../components/forum_banner.tsx'
import type { ForumView } from '../../ports/queries/forum_queries.ts'
import './browse_forums_page.css'

export function BrowseForumsPage({ forums, createForumHref }: { forums: readonly ForumView[]; createForumHref: string }) {
  return (
    <main id="main-content">
      <ForumBanner title="Forums" heading />
      <div className="shell forum-directory-content">
        <ul className="forum-directory-list" role="list">
          {forums.map(forum => {
            const titleId = `forum-name-${forum.id}`
            const descriptionId = forum.description ? `forum-description-${forum.id}` : undefined
            return (
              <li key={forum.id}>
                <a
                  className="list-row-link forum-directory-row"
                  href={forumPath(forum.slug)}
                  aria-labelledby={titleId}
                  aria-describedby={descriptionId}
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
      </div>
    </main>
  )
}
