import { createRoot } from 'react-dom/client'
import { ParticipantApp } from '../src/app/participant_app.tsx'
import { DemoSignIn } from './demo_sign_in.tsx'
import { forumClient } from './forum_client.ts'

createRoot(document.getElementById('root')!).render(
  <ParticipantApp
    api={forumClient}
    renderSignIn={onSignIn => <DemoSignIn onSignIn={onSignIn} />}
  />,
)
