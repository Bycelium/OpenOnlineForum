import { useRef } from 'react'
import { AccountMenu, type AccountMenuProps } from './account_menu.tsx'

export function SiteHeader({ account, signInHref }: { account?: AccountMenuProps; signInHref?: string }) {
  const homeLink = useRef<HTMLAnchorElement>(null)

  return (
    <header className="site-header">
      <div className="shell site-header-inner">
        <a className="brand" href="/" ref={homeLink}>
          <span className="brand-icon" aria-hidden="true"><span /></span>
          Open Online Forums
        </a>
        {account && <AccountMenu {...account} afterSignOut={() => homeLink.current?.focus({ preventScroll: true })} />}
        {signInHref && <a className="button button-primary site-header-sign-in" href={signInHref}>Sign in</a>}
      </div>
    </header>
  )
}
