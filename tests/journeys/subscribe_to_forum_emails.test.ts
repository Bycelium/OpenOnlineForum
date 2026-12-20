import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createDemoNewsletterProvider } from '../../demo/demo_newsletter_provider.ts'
import { browseSessions } from '../../src/use_cases/browse_sessions/browse_sessions.ts'
import { publishTalk } from '../../src/use_cases/publish_talk/publish_talk.ts'
import { subscribeToForumEmails } from '../../src/use_cases/subscribe_to_forum_emails/subscribe_to_forum_emails.ts'
import { alice, bob, forumPublicationFixture } from '../support/forum_publication.ts'
import { openForumLink, openSessionLink } from '../support/public_links.ts'

test('Charlie subscribes by email while signed out, opens the first session, and unsubscribes', async () => {
  const { persistence, givenForum } = forumPublicationFixture()
  const forum = await givenForum({ name: 'Rethink Scientific Incentives' }, alice)
  const newsletter = createDemoNewsletterProvider()
  const browser = newsletter.addBrowser()
  const sharedForum = await openForumLink(persistence.forumQueries, '/rethink-scientific-incentives')
  assert.deepEqual(sharedForum, forum)
  assert.deepEqual(await browseSessions(persistence.sessionQueries, sharedForum.id), [])

  const signup = await subscribeToForumEmails(persistence.forums, newsletter.forBrowser(() => browser), sharedForum.id, 'charlie@example.org')
  assert.deepEqual(signup, { ok: true, value: null })
  const publication = await publishTalk(persistence, newsletter, bob, sharedForum.id, {
    title: 'Rewarding shared research data',
    abstract: 'Cleaning and documenting a dataset can take months. I’ll compare how journals and hiring committees credit the researchers who prepare reusable data, then propose a way to report those contributions in each paper.',
    estimatedDurationMinutes: 5,
    presentationLanguage: 'French',
  })
  assert.ok(publication.ok)
  assert.equal(publication.newsletter, 'accepted')

  const inbox = newsletter.inbox(browser)
  assert.equal(inbox.length, 1)
  const [email] = inbox
  assert.equal(email.forumName, forum.name)
  assert.equal(email.sessionTitle, publication.value.title)
  assert.equal(email.authorHandle, bob.handle)
  assert.equal(email.sessionPath, '/rethink-scientific-incentives/rewarding-shared-research-data')
  assert.deepEqual(await openSessionLink(persistence, email.sessionPath), { forum, session: publication.value })

  const token = new URLSearchParams(email.unsubscribePath.split('?')[1]).get('token')
  assert.ok(token)
  assert.deepEqual(newsletter.readUnsubscribeInfo(token), { forumName: forum.name, unsubscribed: false })
  assert.deepEqual(newsletter.unsubscribe(token, new Date().toISOString()), { forumName: forum.name, unsubscribed: true })
  const laterPublication = await publishTalk(persistence, newsletter, bob, sharedForum.id, {
    title: 'Rewarding shared research software',
    abstract: 'Credit the researchers who maintain reusable code.',
    estimatedDurationMinutes: 15,
    presentationLanguage: 'English',
  })
  assert.ok(laterPublication.ok)
  assert.equal(laterPublication.newsletter, 'accepted')
  assert.equal(newsletter.inbox(browser).length, 1)
})
