import { createRoot } from 'react-dom/client'
import { lookupAuthorProfiles } from '../client/author_profiles.ts'
import { forumClient, subscribeToForum } from '../client/forum_client.ts'
import { searchProfiles } from '../client/profile_search.ts'
import { forumEmailPage } from '../src/app/forum_email_page.tsx'
import { ParticipantApp } from '../src/app/participant_app.tsx'
import { SignInPanel } from '../src/use_cases/sign_in_with_atproto/sign_in_panel.tsx'
import { SubscribeToForumEmails } from '../src/use_cases/subscribe_to_forum_emails/subscribe_to_forum_emails.tsx'

const { pathname, search } = window.location
createRoot(document.getElementById('root')!).render(
  forumEmailPage(pathname, search) ?? (
    <ParticipantApp
      api={forumClient}
      lookupAuthorProfiles={lookupAuthorProfiles}
      renderForumHeader={forum => <SubscribeToForumEmails forum={forum} subscribe={subscribeToForum} />}
      renderSignIn={(_onSignIn, returnTo, standalone, bookmark) => (
        <SignInPanel
          standalone={standalone}
          showInterestNotice
          start={handle => forumClient.startAtprotoSignIn(handle, returnTo, bookmark)}
          searchProfiles={searchProfiles}
        />
      )}
    />
  ),
)
