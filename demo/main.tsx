import { createRoot } from 'react-dom/client'
import { forumClient } from '../client/forum_client.ts'
import { ParticipantApp } from '../src/app/participant_app.tsx'
import { forumEmailPage } from '../src/app/forum_email_page.tsx'
import { SubscribeToForumEmails } from '../src/use_cases/subscribe_to_forum_emails/subscribe_to_forum_emails.tsx'
import { DemoSignIn } from './demo_sign_in.tsx'
import { subscribeToForum } from './forum_client.ts'

const root = createRoot(document.getElementById('root')!)
const { pathname, search } = window.location
const simulated = !document.querySelector('meta[name="demo-email-delivery"]')
const signupNotice = simulated
  ? 'Use an example email address. This demo does not send email.'
  : 'Use the configured test inbox. Sending is controlled from the terminal.'

root.render(
  forumEmailPage(pathname, search, { signupNotice, simulated }) ?? (
    <ParticipantApp
      api={forumClient}
      renderForumHeader={forum => <SubscribeToForumEmails forum={forum} subscribe={subscribeToForum} signupNotice={signupNotice} />}
      renderSignIn={(onSignIn, returnTo, standalone) => <DemoSignIn onSignIn={onSignIn} returnTo={returnTo} standalone={standalone} />}
    />
  ),
)
