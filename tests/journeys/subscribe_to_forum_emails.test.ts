import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createForumEmailStore } from '../../src/adapters/persistence/forum_emails/index.ts'
import type { ForumEmailMessage } from '../../src/ports/forum_email_delivery.ts'
import { browseSessions } from '../../src/use_cases/browse_sessions/browse_sessions.ts'
import { createForumEmails } from '../../src/use_cases/forum_emails/forum_emails.ts'
import { publishTalk } from '../../src/use_cases/publish_talk/publish_talk.ts'
import { subscribeToForumEmails } from '../../src/use_cases/subscribe_to_forum_emails/subscribe_to_forum_emails.ts'
import { alice, bob, forumPublicationFixture } from '../support/forum_publication.ts'
import { openForumLink, openSessionLink } from '../support/public_links.ts'

test('Charlie subscribes while signed out, opens a session from his forum digest, and unsubscribes', async t => {
  const { persistence, givenForum } = forumPublicationFixture()
  const forum = await givenForum({ name: 'Rethink Scientific Incentives' }, alice)
  const store = createForumEmailStore()
  t.after(() => store.close())
  const inbox: ForumEmailMessage[] = []
  let time = new Date('2026-12-21T09:00:00Z')
  const now = () => time
  const emails = createForumEmails({
    ...persistence, store, now, origin: 'https://forums.example.org', from: 'Open Online Forums <forum@example.org>',
    replyTo: 'updates@example.org', postalAddress: '100 Example Avenue',
    sender: {
      async send(message) {
        inbox.push(message)
        return { status: 'accepted', providerMessageId: message.key }
      },
    },
  })
  const sharedForum = await openForumLink(persistence.forumQueries, '/rethink-scientific-incentives')
  assert.deepEqual(sharedForum, forum)
  assert.deepEqual(await browseSessions(persistence.sessionQueries, sharedForum.id), [])

  const signup = await subscribeToForumEmails(persistence.forums, emails, sharedForum.id, 'charlie@example.org', now)
  assert.deepEqual(signup, { ok: true, value: null })
  time = new Date('2026-12-21T09:05:00Z')
  const publication = await publishTalk(persistence, bob, sharedForum.id, {
    title: 'Rewarding shared research data',
    abstract: 'Cleaning and documenting a dataset can take months. I’ll compare how journals and hiring committees credit the researchers who prepare reusable data, then propose a way to report those contributions in each paper.',
    estimatedDurationMinutes: 5,
    presentationLanguage: 'French',
  }, now)
  assert.ok(publication.ok)
  await emails.run()
  assert.equal(inbox.length, 0)

  time = new Date('2026-12-21T16:00:00Z')
  await emails.run()
  assert.equal(inbox.length, 1)
  const [email] = inbox
  assert.ok(email.subject.includes(forum.name))
  assert.ok(email.text.includes(publication.value.title))
  assert.ok(email.text.includes(bob.handle))
  const sessionLink = 'https://forums.example.org/rethink-scientific-incentives/rewarding-shared-research-data'
  assert.ok(email.text.includes(sessionLink))
  assert.deepEqual(await openSessionLink(persistence, new URL(sessionLink).pathname), { forum, session: publication.value })

  const stopLink = email.text.match(/https:\/\/forums\.example\.org\/email\/forum\/unsubscribe\?token=\S+/)?.[0]
  assert.ok(stopLink)
  const token = new URL(stopLink).searchParams.get('token')
  assert.ok(token)
  assert.deepEqual(emails.readUnsubscribeInfo(token), { forumName: forum.name, unsubscribed: false })
  assert.deepEqual(emails.unsubscribe(token), { forumName: forum.name, unsubscribed: true })

  time = new Date('2026-12-22T09:00:00Z')
  const laterPublication = await publishTalk(persistence, bob, sharedForum.id, {
    title: 'Rewarding shared research software',
    abstract: 'Credit the researchers who maintain reusable code.',
    estimatedDurationMinutes: 15,
    presentationLanguage: 'English',
  }, now)
  assert.ok(laterPublication.ok)
  time = new Date('2026-12-22T16:00:00Z')
  await emails.run()
  assert.equal(inbox.length, 1)

  assert.deepEqual(await subscribeToForumEmails(persistence.forums, emails, sharedForum.id, 'charlie@example.org', now), signup)
  await emails.run()
  assert.equal(inbox.length, 2)
  assert.equal(inbox[1].kind, 'rejoin')
  const rejoinLink = inbox[1].text.match(/https:\/\/forums\.example\.org\/email\/forum\/rejoin\?token=\S+/)?.[0]
  assert.ok(rejoinLink)
  const rejoinToken = new URL(rejoinLink).searchParams.get('token')
  assert.ok(rejoinToken)
  assert.deepEqual(emails.readRejoinInfo(rejoinToken), { forumName: forum.name })
  assert.deepEqual(emails.confirmRejoin(rejoinToken), { forumName: forum.name })

  time = new Date('2026-12-23T09:00:00Z')
  const newPublication = await publishTalk(persistence, bob, sharedForum.id, {
    title: 'How communities maintain reusable research tools',
    abstract: 'Describe how a forum can reward people who maintain research tools.',
    estimatedDurationMinutes: 10,
    presentationLanguage: 'English',
  }, now)
  assert.ok(newPublication.ok)

  time = new Date('2026-12-23T16:00:00Z')
  await emails.run()
  assert.equal(inbox.length, 3)
  assert.match(inbox[2].text, /How communities maintain reusable research tools/)
  assert.doesNotMatch(inbox[2].text, /Rewarding shared research software/)
})
