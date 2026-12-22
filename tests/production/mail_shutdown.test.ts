import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createForumEmailStore } from '../../src/adapters/persistence/forum_emails/index.ts'
import type { ForumEmailMessage } from '../../src/ports/forum_email_delivery.ts'
import { createForumEmails } from '../../src/use_cases/forum_emails/forum_emails.ts'
import { subscribeToForumEmails } from '../../src/use_cases/subscribe_to_forum_emails/subscribe_to_forum_emails.ts'
import { forumPublicationFixture, methodsTalk } from '../support/forum_publication.ts'

test('shutdown leaves the remaining prepared messages available for the next worker', async t => {
  const controller = new AbortController()
  const { persistence, givenForum, givenTalk } = forumPublicationFixture()
  const forum = await givenForum()
  const store = createForumEmailStore()
  t.after(() => store.close())
  const messages: ForumEmailMessage[] = []
  const config = {
    ...persistence, store, from: 'Forum <forum@example.org>', replyTo: 'reply@example.org',
    postalAddress: '100 Example Avenue', origin: 'https://forums.example.org',
    now: () => new Date('2026-12-21T16:00:00Z'),
  }
  const emails = createForumEmails({
    ...config,
    sender: {
      async send(message) {
        messages.push(message)
        controller.abort()
        return { status: 'accepted', providerMessageId: message.key }
      },
    },
  })
  const signupTime = () => new Date('2026-12-21T12:00:00Z')
  await subscribeToForumEmails(persistence.forums, emails, forum.id, 'one@example.org', signupTime)
  await subscribeToForumEmails(persistence.forums, emails, forum.id, 'two@example.org', signupTime)
  await givenTalk(forum, methodsTalk, '2026-12-21T13:00:00Z')

  await assert.rejects(emails.run({ signal: controller.signal }), { name: 'AbortError' })
  assert.equal(messages.length, 1)

  const restarted = createForumEmails({
    ...config,
    sender: {
      async send(message) {
        messages.push(message)
        return { status: 'accepted', providerMessageId: message.key }
      },
    },
  })
  await restarted.run({ prepareDigests: false })
  assert.deepEqual(messages.map(message => message.to), ['one@example.org', 'two@example.org'])
})
