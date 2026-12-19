import type { ForumNewsletter, ForumNewsletterSignup, ForumProposalAnnouncement } from '../../src/ports/forum_newsletter.ts'

export function recordingForumNewsletter() {
  const signups: ForumNewsletterSignup[] = []
  const announcements: ForumProposalAnnouncement[] = []

  const newsletter: ForumNewsletter = {
    async subscribe(signup) { signups.push(signup) },
    async publishProposal(announcement) { announcements.push(announcement) },
  }
  return { newsletter, signups, announcements }
}
