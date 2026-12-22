import { SiteHeader } from '../../app/site_header.tsx'
import { ForumBanner } from '../../components/forum_banner.tsx'

export function EmailPrivacyPage({ signupNotice, simulated }: { signupNotice?: string; simulated?: boolean }) {
  return (
    <>
      <SiteHeader />
      <main id="main-content">
        <ForumBanner title="Privacy information" heading />
        <div className="shell">
          <section className="editor-form" aria-labelledby="email-privacy-title">
            <h2 id="email-privacy-title">Forum emails</h2>
            {signupNotice && <p>{signupNotice}</p>}
            <p>Open Online Forums uses your address to manage your subscriptions and send daily digests when a forum you subscribe to has new sessions. After you unsubscribe, signing up again sends a confirmation link to your address.</p>
            {!simulated && <p>Lettermint processes your email address and message to deliver forum emails.</p>}
            <p>Your address stays private from other readers, forum creators, and session authors.</p>
            <p>Use the Unsubscribe link in a digest to stop emails from that forum.</p>
            <p>We keep subscription and opt-out history with your address so we can honor your choices. We keep addresses that hard bounce or receive a spam complaint on a list that stops further forum emails across all forums.</p>
          </section>
        </div>
      </main>
    </>
  )
}
