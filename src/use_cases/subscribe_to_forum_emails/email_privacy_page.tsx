import { SiteHeader } from '../../app/site_header.tsx'
import { ForumBanner } from '../../components/forum_banner.tsx'

export function EmailPrivacyPage({ signupNotice }: { signupNotice?: string }) {
  return (
    <>
      <SiteHeader />
      <main id="main-content">
        <ForumBanner title="Privacy information" heading />
        <div className="shell">
          <section className="editor-form" aria-labelledby="email-privacy-title">
            <h2 id="email-privacy-title">Proposal emails</h2>
            {signupNotice && <p>{signupNotice}</p>}
            <p>Open Online Forums uses your address to send you each new proposal from the forum you subscribe to. Your email address stays private from other readers, forum creators, and proposal authors.</p>
            <p>Each email includes an Unsubscribe link that stops proposal emails to that address for that forum.</p>
          </section>
        </div>
      </main>
    </>
  )
}
