import { createRoot } from 'react-dom/client'
import { forumClient } from '../client/forum_client.ts'
import { ParticipantApp } from '../src/app/participant_app.tsx'
import { forumEmailPage } from '../src/app/forum_email_page.tsx'
import { SubscribeToForumEmails } from '../src/use_cases/subscribe_to_forum_emails/subscribe_to_forum_emails.tsx'
import { DemoSignIn } from './demo_sign_in.tsx'
import { lookupDemoAuthorProfiles } from './author_profiles.ts'
import { subscribeToForum } from './forum_client.ts'

const root = createRoot(document.getElementById('root')!)
const { pathname, search } = window.location
const lettermintAddress = document.querySelector<HTMLMetaElement>('meta[name="demo-email-delivery"]')?.content
const signupNotice = lettermintAddress
  ? `Use ${lettermintAddress} for a Lettermint preview. Messages for other addresses stay in this browser's demo inbox.`
  : 'Use an example email address. This demo does not send email.'

root.render(
  forumEmailPage(pathname, search, { signupNotice, simulated: true }) ?? (
    <ParticipantApp
      api={forumClient}
      lookupAuthorProfiles={lookupDemoAuthorProfiles}
      renderForumHeader={forum => <SubscribeToForumEmails forum={forum} subscribe={subscribeToForum} signupNotice={signupNotice} />}
      renderSignIn={(onSignIn, returnTo, standalone, bookmark) => <DemoSignIn onSignIn={onSignIn} returnTo={returnTo} standalone={standalone} bookmark={bookmark} />}
    />
  ),
)
