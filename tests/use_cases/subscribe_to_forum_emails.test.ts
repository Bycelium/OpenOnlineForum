import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ForumEmailSignup } from '../../src/domain/forum_email.ts'
import { subscribeToForumEmails } from '../../src/use_cases/subscribe_to_forum_emails/subscribe_to_forum_emails.ts'
import { forumPublicationFixture } from '../support/forum_publication.ts'

test('email signup sends a normalized address and the forum signup details to the application service', async () => {
  const fixture = await givenForumOpenForSubscriptions()
  const submittedAt = '2026-12-19T09:00:00.000Z'

  const result = await fixture.whenSubscribing(' Charlie@Example.ORG ', fixture.forum.id, submittedAt)

  fixture.thenSignupSucceeds(result)
  fixture.thenOneSignupRequestIsRecorded('charlie@example.org', submittedAt)
})

test('an invalid address is rejected before signup reaches the application service', async () => {
  const fixture = await givenForumOpenForSubscriptions()
  const longDomain = ['a'.repeat(63), 'b'.repeat(63), 'c'.repeat(63)].join('.')
  const invalidAddresses = [
    `${'a'.repeat(63)}@${longDomain}`,
    'charlie.example.org',
    'charlie@@example.org',
    `${'a'.repeat(65)}@example.org`,
    'charlie..reader@example.org',
    'charlie@',
    'charlie@-example.org',
  ]

  for (const address of invalidAddresses) {
    const result = await fixture.whenSubscribing(address)

    fixture.thenAddressIsRejected(result, address)
  }

  fixture.thenNoSignupRequestIsRecorded()
})

test('an unavailable forum cannot accept email subscriptions', async () => {
  const fixture = await givenForumOpenForSubscriptions()

  const result = await fixture.whenSubscribing('charlie@example.org', 'missing-forum')

  fixture.thenForumIsUnavailable(result)
  fixture.thenNoSignupRequestIsRecorded()
})

test('a storage failure is reported so the reader can retry signup', async () => {
  const fixture = await givenForumOpenForSubscriptions()

  const signup = fixture.whenSignupFails()

  await fixture.thenSignupFailureIsReported(signup)
})

type Signup = Awaited<ReturnType<typeof subscribeToForumEmails>>

async function givenForumOpenForSubscriptions() {
  const { persistence, givenForum } = forumPublicationFixture()
  const signups: ForumEmailSignup[] = []
  const emails = { async subscribe(signup: ForumEmailSignup) { signups.push(signup) } }
  const forum = await givenForum({ name: 'Rethink Scientific Incentives' })
  return {
    forum,
    whenSubscribing(address: string, forumId = forum.id, submittedAt?: string) {
      return subscribeToForumEmails(persistence.forums, emails, forumId, address,
        submittedAt === undefined ? undefined : () => new Date(submittedAt))
    },
    whenSignupFails() {
      const unavailableEmails = {
        async subscribe() { throw new Error('Email storage unavailable') },
      }
      return subscribeToForumEmails(persistence.forums, unavailableEmails, forum.id, 'charlie@example.org')
    },
    thenSignupSucceeds(result: Signup) {
      assert.deepEqual(result, { ok: true, value: null })
    },
    thenOneSignupRequestIsRecorded(email: string, submittedAt: string) {
      const expected: ForumEmailSignup = {
        forumId: forum.id, forumName: forum.name, email, submittedAt, wordingVersion: 'forum-digests-v1',
      }
      assert.deepEqual(signups, [expected])
    },
    thenAddressIsRejected(result: Signup, address: string) {
      assert.ok(!result.ok && result.error === 'invalid_input', `Expected signup to reject ${address}`)
    },
    thenForumIsUnavailable(result: Signup) {
      assert.ok(!result.ok && result.error === 'not_found')
    },
    thenNoSignupRequestIsRecorded() {
      assert.deepEqual(signups, [])
    },
    async thenSignupFailureIsReported(signup: Promise<Signup>) {
      await assert.rejects(signup, /Email storage unavailable/)
    },
  }
}
