import { createRoot } from 'react-dom/client'
import { forumClient } from '../client/forum_client.ts'
import { ParticipantApp } from '../src/app/participant_app.tsx'
import { emailPrivacyPath } from '../src/app/paths.ts'
import { EmailPrivacyPage } from '../src/use_cases/subscribe_to_forum_emails/email_privacy_page.tsx'
import { SubscribeToForumEmails } from '../src/use_cases/subscribe_to_forum_emails/subscribe_to_forum_emails.tsx'
import { DemoUnsubscribe } from './demo_newsletter.tsx'
import { DemoSignIn } from './demo_sign_in.tsx'
import { subscribeToForum } from './forum_client.ts'
import { demoUnsubscribePath } from './newsletter_paths.ts'

const root = createRoot(document.getElementById('root')!)
const { pathname, search } = window.location
const signupNotice = 'Use an example email address. This demo does not send email.'

if (pathname === demoUnsubscribePath) {
  root.render(<DemoUnsubscribe token={new URLSearchParams(search).get('token') ?? ''} />)
} else if (pathname === emailPrivacyPath) {
  root.render(<EmailPrivacyPage signupNotice={signupNotice} />)
} else {
  root.render(
    <ParticipantApp
      api={forumClient}
      renderForumHeader={forum => <SubscribeToForumEmails forum={forum} subscribe={subscribeToForum} signupNotice={signupNotice} />}
      renderSignIn={(onSignIn, returnTo, standalone) => <DemoSignIn onSignIn={onSignIn} returnTo={returnTo} standalone={standalone} />}
    />,
  )
}
