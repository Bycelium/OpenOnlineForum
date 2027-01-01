import { useRef, type MouseEventHandler } from 'react'
import { SeatRing } from '../components/seat_ring.tsx'
import { AccountMenu, type AccountMenuProps } from './account_menu.tsx'

export function SiteHeader({ account, signInHref, onHome }: {
  account?: AccountMenuProps
  signInHref?: string
  onHome?: MouseEventHandler<HTMLAnchorElement>
}) {
  const homeLink = useRef<HTMLAnchorElement>(null)

  return (
    <header className="site-header">
      <div className="shell site-header-inner">
        <a className="brand" href="/" ref={homeLink} onClick={onHome}>
          <SeatRing className="brand-icon" />
          Open Online Forums
        </a>
        {account && <AccountMenu {...account} afterSignOut={() => homeLink.current?.focus({ preventScroll: true })} />}
        {signInHref && <a className="button button-primary site-header-sign-in" href={signInHref}>Sign in</a>}
      </div>
    </header>
  )
}
