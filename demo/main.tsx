import { createRoot } from 'react-dom/client'
import { ParticipantApp } from '../src/app/participant_app.tsx'
import { forumClient } from './forum_client.ts'
import { SignInAsAlice } from './sign_in_as_alice.tsx'

createRoot(document.getElementById('root')!).render(
  <ParticipantApp
    api={forumClient}
    renderSignIn={(onSignIn, inForum) => <SignInAsAlice onSignIn={onSignIn} inForum={inForum} />}
  />,
)
