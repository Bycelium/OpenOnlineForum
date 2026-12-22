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

root.render(
  forumEmailPage(pathname, search) ?? (
    <ParticipantApp
      api={forumClient}
      lookupAuthorProfiles={lookupDemoAuthorProfiles}
      renderForumHeader={forum => <SubscribeToForumEmails forum={forum} subscribe={subscribeToForum} />}
      renderSignIn={(onSignIn, returnTo, standalone, bookmark) => <DemoSignIn onSignIn={onSignIn} returnTo={returnTo} standalone={standalone} bookmark={bookmark} />}
    />
  ),
)
