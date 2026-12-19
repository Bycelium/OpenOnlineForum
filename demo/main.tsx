import { createRoot } from 'react-dom/client'
import { ParticipantApp } from '../src/app/participant_app.tsx'
import { DemoInbox, DemoUnsubscribe } from './demo_newsletter.tsx'
import { DemoSignIn } from './demo_sign_in.tsx'
import { forumClient } from './forum_client.ts'
import { demoInboxPath, demoUnsubscribePath } from './newsletter_paths.ts'

const root = createRoot(document.getElementById('root')!)
const { pathname, search } = window.location

if (pathname === demoInboxPath) {
  root.render(<DemoInbox />)
} else if (pathname === demoUnsubscribePath) {
  root.render(<DemoUnsubscribe token={new URLSearchParams(search).get('token') ?? ''} />)
} else {
  root.render(
    <ParticipantApp
      api={forumClient}
      demoInboxHref={demoInboxPath}
      renderSignIn={onSignIn => <DemoSignIn onSignIn={onSignIn} />}
    />,
  )
}
