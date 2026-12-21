import { createRoot } from 'react-dom/client'
import { forumClient } from '../client/forum_client.ts'
import { searchProfiles } from '../client/profile_search.ts'
import { ParticipantApp } from '../src/app/participant_app.tsx'
import { SignInPanel } from '../src/use_cases/sign_in_with_atproto/sign_in_panel.tsx'

createRoot(document.getElementById('root')!).render(
  <ParticipantApp
    api={forumClient}
    renderSignIn={(_onSignIn, returnTo, standalone) => (
      <SignInPanel
        standalone={standalone}
        start={handle => forumClient.startAtprotoSignIn(handle, returnTo)}
        searchProfiles={searchProfiles}
      />
    )}
  />,
)
