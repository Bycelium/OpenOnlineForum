import { createRoot } from 'react-dom/client'
import { ParticipantApp } from '../src/app/participant_app.tsx'
import { DemoUnsubscribe } from './demo_newsletter.tsx'
import { DemoSignIn } from './demo_sign_in.tsx'
import { forumClient } from './forum_client.ts'
import { demoUnsubscribePath } from './newsletter_paths.ts'

const root = createRoot(document.getElementById('root')!)
const { pathname, search } = window.location

if (pathname === demoUnsubscribePath) {
  root.render(<DemoUnsubscribe token={new URLSearchParams(search).get('token') ?? ''} />)
} else {
  root.render(
    <ParticipantApp
      api={forumClient}
      emailSignupNotice="Use an example email address. This demo does not send email."
      renderSignIn={(onSignIn, returnTo, standalone) => <DemoSignIn onSignIn={onSignIn} returnTo={returnTo} standalone={standalone} />}
    />,
  )
}
