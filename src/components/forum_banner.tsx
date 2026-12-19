import type { ReactNode, Ref } from 'react'
import './forum_banner.css'

function ForumOrbits() {
  return (
    <div className="forum-orbits" aria-hidden="true">
      <div className="orbit-crosshair" />
      <div className="orbit-circle" />
      <div className="orbit-ring orbit-ring-first"><span /></div>
      <div className="orbit-ring orbit-ring-second"><span /></div>
      <div className="orbit-ring orbit-ring-third"><span /></div>
      <div className="orbit-center" />
    </div>
  )
}

export function ForumBanner({ title, description, heading = false, headingRef, actions }: {
  title: string
  description?: string
  heading?: boolean
  headingRef?: Ref<HTMLHeadingElement>
  actions?: ReactNode
}) {
  const Banner = heading ? 'header' : 'div'

  return (
    <Banner className="forum-banner">
      <div className={actions ? 'shell forum-banner-inner forum-banner-with-actions' : 'shell forum-banner-inner'}>
        <div className="forum-banner-copy">
          {heading
            ? <h1 className="forum-banner-title" ref={headingRef} tabIndex={headingRef ? -1 : undefined}>{title}</h1>
            : <p className="forum-banner-title">{title}</p>}
          {description && <p className="forum-banner-description">{description}</p>}
        </div>
        {actions ? <div className="forum-banner-actions">{actions}</div> : <ForumOrbits />}
      </div>
    </Banner>
  )
}
