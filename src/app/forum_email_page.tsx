import { ForumEmailConfirmation } from '../use_cases/subscribe_to_forum_emails/forum_email_confirmation.tsx'
import { EmailPrivacyPage } from '../use_cases/subscribe_to_forum_emails/email_privacy_page.tsx'
import { forumRejoinPath, forumUnsubscribePath } from './forum_email_paths.ts'
import { emailPrivacyPath } from './paths.ts'

export function forumEmailPage(path: string, query: string) {
  if (path === emailPrivacyPath) return <EmailPrivacyPage />
  if (path === forumUnsubscribePath || path === forumRejoinPath) {
    const token = new URLSearchParams(query).get('token') ?? ''
    const action = path === forumUnsubscribePath ? 'unsubscribe' : 'rejoin'
    return <ForumEmailConfirmation token={token} action={action} />
  }
}
