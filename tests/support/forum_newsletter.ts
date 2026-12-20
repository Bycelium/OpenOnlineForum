import type { ForumNewsletter, ForumNewsletterSignup, ForumSessionAnnouncement } from '../../src/ports/forum_newsletter.ts'

export function recordingForumNewsletter() {
  const signups: ForumNewsletterSignup[] = []
  const announcements: ForumSessionAnnouncement[] = []

  const newsletter: ForumNewsletter = {
    async subscribe(signup) { signups.push(signup) },
    async publishSession(announcement) { announcements.push(announcement) },
  }
  return { newsletter, signups, announcements }
}
