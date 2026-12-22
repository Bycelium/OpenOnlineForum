import { SiteHeader } from '../../app/site_header.tsx'
import { ForumBanner } from '../../components/forum_banner.tsx'

export function EmailPrivacyPage() {
  return (
    <>
      <SiteHeader />
      <main id="main-content">
        <ForumBanner title="Privacy information" heading />
        <div className="shell">
          <section className="editor-form" aria-labelledby="email-privacy-title">
            <h2 id="email-privacy-title">Forum emails</h2>
            <p>On openonlineforums.org, we use your email address to manage subscriptions and send at most one update per forum per day, when there are new sessions.</p>
            <p>Lettermint processes your email address and message to deliver forum emails. Your address stays private from other readers, forum creators, and session authors.</p>
            <p>Use the Unsubscribe link in any update to stop emails from that forum. If you sign up again, we send a confirmation link to your address.</p>
            <p>We keep subscription and opt-out history with your address to honor your choices. A hard bounce or spam complaint stops future emails from all forums to that address.</p>
          </section>
        </div>
      </main>
    </>
  )
}
