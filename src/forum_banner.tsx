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

export function ForumBanner({ title, description }: { title: string; description?: string }) {
  return (
    <header className="forum-banner">
      <div className="forum-banner-copy">
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      <ForumOrbits />
    </header>
  )
}
