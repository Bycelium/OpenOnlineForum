import type { ReactNode, Ref } from 'react'
import { forumHue } from './forum_hue.ts'
import { SeatRing } from './seat_ring.tsx'
import './forum_banner.css'

export function ForumBanner({ title, description, slug, heading = false, headingRef, actions }: {
  title: string
  description?: string
  slug?: string
  heading?: boolean
  headingRef?: Ref<HTMLHeadingElement>
  actions?: ReactNode
}) {
  const Banner = heading ? 'header' : 'div'

  return (
    <Banner className={slug === undefined ? 'forum-banner' : `forum-banner forum-banner-${forumHue(slug)}`}>
      <div className={actions ? 'shell forum-banner-inner forum-banner-with-actions' : 'shell forum-banner-inner'}>
        <div className="forum-banner-copy">
          {heading
            ? <h1 className="forum-banner-title" ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{title}</h1>
            : <p className="forum-banner-title">{title}</p>}
          {description && <p className="forum-banner-description">{description}</p>}
        </div>
        {actions ? <div className="forum-banner-actions">{actions}</div> : <SeatRing className="forum-banner-seats" />}
      </div>
    </Banner>
  )
}
