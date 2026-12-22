import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createForumEmailStore } from '../../src/adapters/persistence/forum_emails/index.ts'
import { sessionPath } from '../../src/app/paths.ts'
import type { ForumEmailMessage, ForumEmailOutcome } from '../../src/ports/forum_email_delivery.ts'
import { editTalk } from '../../src/use_cases/edit_talk/edit_talk.ts'
import { createForumEmails } from '../../src/use_cases/forum_emails/forum_emails.ts'
import { subscribeToForumEmails } from '../../src/use_cases/subscribe_to_forum_emails/subscribe_to_forum_emails.ts'
import { alice, forumPublicationFixture, methodsTalk } from '../support/forum_publication.ts'

const origin = 'https://forum.example.org'
const charlie = 'charlie@example.org'
const dana = 'dana@example.org'

async function givenEmailSubscriptions(beforeSend?: (message: ForumEmailMessage) => Promise<void>) {
  const fixture = forumPublicationFixture()
  const { persistence } = fixture
  const forum = await fixture.givenForum({ name: 'Research & Credit' })
  const secondForum = await fixture.givenForum({ name: 'Mapping the Ocean Floor' })
  let time = new Date('2026-12-18T10:00:00Z')
  const now = () => time
  const store = createForumEmailStore()
  const messages: { message: ForumEmailMessage; context?: string }[] = []
  const outcomes: ForumEmailOutcome[] = []
  const configuration = {
    store, ...persistence, origin, from: 'Open Online Forums <digest@example.org>',
    replyTo: 'updates@example.org', postalAddress: '100 Example Avenue, Building A & B', now,
    sender: {
      async send(message: ForumEmailMessage, context?: string): Promise<ForumEmailOutcome> {
        messages.push({ message, context })
        await beforeSend?.(message)
        return outcomes.shift() ?? { status: 'accepted', providerMessageId: 'mail-' + messages.length }
      },
    },
  }
  const emails = createForumEmails(configuration)
  return {
    ...fixture, configuration, store, forum, secondForum, emails, messages, outcomes, now,
    setTime(when: string) { time = new Date(when) },
    async subscribe(email = charlie, forumId = forum.id, deliveryContext = 'charlie-browser') {
      return subscribeToForumEmails(persistence.forums, {
        subscribe: signup => emails.subscribe({ ...signup, deliveryContext }),
      }, forumId, email, now)
    },
    publish(title: string, target = forum) {
      return fixture.givenTalk(target, { ...methodsTalk, title }, now().toISOString())
    },
  }
}

function tokenFrom(path: string, text: string): string {
  const url = text.split(/\s+/).find(part => part.startsWith(origin + path))
  assert.ok(url)
  const token = new URL(url).searchParams.get('token')
  assert.ok(token)
  return token
}

test('scheduled digests catch up missed periods and keep each forum and recipient independent', async t => {
  const app = await givenEmailSubscriptions()
  t.after(() => app.store.close())
  await app.publish('Before signup')
  app.setTime('2026-12-18T10:01:00Z')
  await app.subscribe(' Charlie@Example.ORG ')
  await app.subscribe(dana, app.forum.id, 'dana-browser')
  await app.subscribe(charlie, app.secondForum.id)
  await app.subscribe(charlie, app.forum.id, 'different-browser')
  app.setTime('2026-12-18T11:00:00Z')
  const first = await app.publish('An <important> & "new" idea')
  await app.publish('A second idea')
  await app.publish('Survey a coast', app.secondForum)

  app.setTime('2026-12-18T15:59:59Z')
  await app.emails.run()
  assert.equal(app.messages.length, 0)

  app.setTime('2026-12-19T16:00:00Z')
  await app.emails.run()
  assert.equal(app.messages.length, 3)
  const firstDigest = app.messages.find(({ message }) => message.to === charlie && message.subject.includes(app.forum.name))
  assert.ok(firstDigest)
  assert.equal(firstDigest.context, 'charlie-browser')
  assert.equal(firstDigest.message.from, 'Open Online Forums <digest@example.org>')
  assert.equal(firstDigest.message.replyTo, 'updates@example.org')
  assert.ok(firstDigest.message.listId)
  assert.match(firstDigest.message.text, /100 Example Avenue/)
  assert.match(firstDigest.message.text, /alice\.example\.org/)
  assert.ok(firstDigest.message.text.includes(origin + sessionPath(app.forum.slug, first.slug)))
  assert.match(firstDigest.message.html, /An &lt;important&gt; &amp; &quot;new&quot; idea/)
  assert.match(firstDigest.message.html, /Open Online Forums/)
  assert.match(firstDigest.message.html, /Research &amp; Credit/)
  assert.match(firstDigest.message.html, /2 new sessions/i)
  assert.ok(firstDigest.message.html.includes(`href="${origin + sessionPath(app.forum.slug, first.slug)}"`))
  assert.match(firstDigest.message.html, /@alice\.example\.org/)
  assert.match(firstDigest.message.html, /subscribed to updates/i)
  assert.match(firstDigest.message.html, /updates@example\.org/)
  assert.match(firstDigest.message.html, /100 Example Avenue, Building A &amp; B/)
  const unsubscribeToken = tokenFrom('/email/forum/unsubscribe', firstDigest.message.text)
  assert.ok(firstDigest.message.html.includes(`href="${origin}/email/forum/unsubscribe?token=${unsubscribeToken}"`))
  assert.match(firstDigest.message.html, />\s*Unsubscribe\s*<\/a>/i)
  const singleDigest = app.messages.find(({ message }) => message.to === charlie && message.subject.includes(app.secondForum.name))
  assert.ok(singleDigest)
  assert.match(singleDigest.message.html, /1 new session\b/i)
  assert.doesNotMatch(singleDigest.message.html, /1 new sessions/i)
  assert.match(firstDigest.message.text, /A second idea/)
  assert.doesNotMatch(firstDigest.message.text, /Before signup|Survey a coast|dana@example\.org/)
  assert.match(firstDigest.message.oneClickUnsubscribeUrl ?? '', /^https:\/\/forum\.example\.org\/api\/email\/forum\/one-click\?token=/)

  app.setTime('2026-12-19T17:00:00Z')
  await app.publish('After the cutoff')
  await app.emails.run()
  assert.equal(app.messages.length, 3)

  app.setTime('2026-12-20T16:00:00Z')
  await app.emails.run()
  assert.equal(app.messages.length, 5)
  assert.match(app.messages[3].message.text, /After the cutoff/)
  assert.doesNotMatch(app.messages[3].message.text, /second idea|Before signup/)
})

test('an opt-out requires one mailbox confirmation before a new subscription can become active', async t => {
  const app = await givenEmailSubscriptions()
  t.after(() => app.store.close())
  const initialSignup = await app.subscribe()
  app.setTime('2026-12-18T12:00:00Z')
  await app.publish('First talk')
  app.setTime('2026-12-18T16:00:00Z')
  await app.emails.run()
  const stopToken = tokenFrom('/email/forum/unsubscribe', app.messages[0].message.text)
  assert.deepEqual(app.emails.readUnsubscribeInfo(stopToken), { forumName: app.forum.name, unsubscribed: false })
  assert.deepEqual(app.emails.readUnsubscribeInfo(stopToken), { forumName: app.forum.name, unsubscribed: false })
  assert.deepEqual(app.emails.unsubscribe(stopToken), { forumName: app.forum.name, unsubscribed: true })
  assert.deepEqual(await app.subscribe('Charlie@Example.org', app.forum.id, 'different-browser'), initialSignup)
  assert.deepEqual(await app.subscribe(), initialSignup)
  await app.emails.run()
  assert.equal(app.messages.length, 2)
  const { message: rejoin, context } = app.messages[1]
  assert.equal(rejoin.kind, 'rejoin')
  assert.equal(context, 'charlie-browser')
  assert.equal(rejoin.text.split('\n\n').at(-1), app.configuration.postalAddress)
  const rejoinToken = tokenFrom('/email/forum/rejoin', rejoin.text)
  assert.match(rejoin.html, /Open Online Forums/)
  assert.match(rejoin.html, /Research &amp; Credit/)
  assert.match(rejoin.html, /24 hours/i)
  assert.match(rejoin.html, /100 Example Avenue, Building A &amp; B/)
  assert.equal((rejoin.html.match(/<a\b/gi) ?? []).length, 1)
  assert.ok(rejoin.html.includes(`href="${origin}/email/forum/rejoin?token=${rejoinToken}"`))
  assert.deepEqual(app.emails.readRejoinInfo(rejoinToken), { forumName: app.forum.name })
  assert.deepEqual(app.emails.readRejoinInfo(rejoinToken), { forumName: app.forum.name })

  app.setTime('2026-12-18T17:00:00Z')
  await app.publish('Published while stopped')
  assert.deepEqual(app.emails.confirmRejoin(rejoinToken), { forumName: app.forum.name })
  assert.equal(app.emails.confirmRejoin(rejoinToken), null)
  assert.equal(app.emails.readRejoinInfo(rejoinToken), null)
  assert.deepEqual(app.emails.unsubscribe(stopToken), { forumName: app.forum.name, unsubscribed: true })

  app.setTime('2026-12-18T17:01:00Z')
  await app.publish('Published after confirmation')
  await app.emails.run()
  assert.equal(app.messages.length, 2)

  app.setTime('2026-12-19T16:00:00Z')
  await app.emails.run()
  assert.equal(app.messages.length, 3)
  assert.match(app.messages[2].message.text, /Published after confirmation/)
  assert.doesNotMatch(app.messages[2].message.text, /Published while stopped/)
  const newStopToken = tokenFrom('/email/forum/unsubscribe', app.messages[2].message.text)
  assert.notEqual(newStopToken, stopToken)
})

test('a temporary failure retries exactly the prepared payload, then skips the accepted session', async t => {
  const app = await givenEmailSubscriptions()
  t.after(() => app.store.close())
  await app.subscribe()
  app.setTime('2026-12-18T12:00:00Z')
  await app.publish('Original title')
  app.setTime('2026-12-18T16:00:00Z')
  app.outcomes.push({ status: 'temporary' })
  await app.emails.run()
  await app.emails.run()
  assert.equal(app.messages.length, 1)

  app.setTime('2026-12-18T17:00:00Z')
  await app.publish('New publication')
  await app.emails.run()
  assert.deepEqual(app.messages[1], app.messages[0])
  await app.emails.run()
  assert.equal(app.messages.length, 2)

  app.setTime('2026-12-19T16:00:00Z')
  await app.emails.run()
  assert.equal(app.messages.length, 3)
  assert.match(app.messages[2].message.text, /New publication/)
  assert.doesNotMatch(app.messages[2].message.text, /Original title/)
})

test('a missing response can replay within 24 hours, then waits for correlated feedback', async t => {
  const app = await givenEmailSubscriptions()
  t.after(() => app.store.close())
  const held: string[] = []
  const emails = createForumEmails({ ...app.configuration, onHeld: () => held.push("held") })
  await app.subscribe()
  app.setTime('2026-12-18T12:00:00Z')
  await app.publish('Uncertain delivery')
  app.setTime('2026-12-18T16:00:00Z')
  app.outcomes.push({ status: 'unknown' }, { status: 'unknown' })
  await emails.run()
  await emails.run()
  assert.equal(app.messages.length, 1)

  app.setTime('2026-12-18T16:02:00Z')
  await emails.run()
  assert.deepEqual(app.messages[1], app.messages[0])
  app.setTime('2026-12-19T16:00:00Z')
  await emails.run()
  assert.equal(app.messages.length, 2)
  assert.deepEqual(held, ["held"])

  app.emails.recordFeedback({
    id: 'accepted-event', kind: 'accepted', providerMessageId: 'provider-accepted', key: app.messages[0].message.key,
  })
  app.setTime('2026-12-20T16:00:00Z')
  await emails.run()
  assert.equal(app.messages.length, 2)
})

test('a hard bounce or complaint suppresses the correlated recipient across forums', async t => {
  const app = await givenEmailSubscriptions()
  t.after(() => app.store.close())
  await app.subscribe()
  await app.subscribe(dana)
  await app.subscribe(charlie, app.secondForum.id)
  app.setTime('2026-12-18T12:00:00Z')
  await app.publish('First forum')
  app.setTime('2026-12-18T16:00:00Z')
  await app.emails.run()
  const toCharlie = app.messages.find(({ message }) => message.to === charlie)
  const toDana = app.messages.find(({ message }) => message.to === dana)
  assert.ok(toCharlie && toDana)
  app.emails.recordFeedback({
    id: 'unrelated', kind: 'hard_bounce', providerMessageId: 'not-found',
  })
  app.emails.recordFeedback({
    id: 'bounce-1', kind: 'hard_bounce', providerMessageId: 'mail-' + (app.messages.indexOf(toCharlie) + 1), key: toCharlie.message.key,
  })
  app.emails.recordFeedback({
    id: 'bounce-1', kind: 'complaint', providerMessageId: 'mail-' + (app.messages.indexOf(toDana) + 1), key: toDana.message.key,
  })
  const stopToken = tokenFrom('/email/forum/unsubscribe', toCharlie.message.text)
  app.emails.unsubscribe(stopToken)
  await app.subscribe()

  app.setTime('2026-12-19T12:00:00Z')
  await app.publish('Reach Dana')
  await app.publish('Suppressed across forums', app.secondForum)
  app.setTime('2026-12-19T16:00:00Z')
  await app.emails.run()
  assert.equal(app.messages.length, 3)
  assert.equal(app.messages[2].message.to, dana)
  assert.match(app.messages[2].message.text, /Reach Dana/)
})

test('quota defers the same message and stops the current run before another handoff', async t => {
  const app = await givenEmailSubscriptions()
  t.after(() => app.store.close())
  await app.subscribe()
  await app.subscribe(dana)
  app.setTime('2026-12-18T12:00:00Z')
  await app.publish('New talk')
  app.setTime('2026-12-18T16:00:00Z')
  app.outcomes.push({ status: 'quota' })
  await app.emails.run()
  assert.equal(app.messages.length, 1)
  app.setTime('2026-12-18T16:59:59Z')
  await app.emails.run()
  assert.equal(app.messages.length, 1)

  app.setTime('2026-12-18T17:00:00Z')
  await app.emails.run()
  assert.equal(app.messages.length, 3)
  assert.ok(app.messages.slice(1).some(delivery => delivery.message.key === app.messages[0].message.key))
})

test('an expired rejoin link cannot activate delivery and a fresh signup can request another', async t => {
  const app = await givenEmailSubscriptions()
  t.after(() => app.store.close())
  assert.equal(app.emails.readUnsubscribeInfo('missing'), null)
  assert.equal(app.emails.unsubscribe('missing'), null)
  assert.equal(app.emails.readRejoinInfo('missing'), null)
  assert.equal(app.emails.confirmRejoin('missing'), null)
  await app.subscribe()
  app.setTime('2026-12-18T12:00:00Z')
  await app.publish('First talk')
  app.setTime('2026-12-18T16:00:00Z')
  await app.emails.run()
  app.emails.unsubscribe(tokenFrom('/email/forum/unsubscribe', app.messages[0].message.text))
  await app.subscribe()
  await app.emails.run()
  const token = tokenFrom('/email/forum/rejoin', app.messages[1].message.text)

  app.setTime('2026-12-19T16:00:00Z')
  assert.equal(app.emails.readRejoinInfo(token), null)
  assert.equal(app.emails.confirmRejoin(token), null)
  await app.subscribe()
  await app.emails.run()
  assert.equal(app.messages.length, 3)
  assert.notEqual(tokenFrom('/email/forum/rejoin', app.messages[2].message.text), token)
})

test('a digest uses the title at preparation and an accepted session never returns after editing', async t => {
  const app = await givenEmailSubscriptions()
  t.after(() => app.store.close())
  await app.subscribe()
  app.setTime('2026-12-18T12:00:00Z')
  const talk = await app.publish('First title')
  const edited = await editTalk(app.persistence.sessions, alice, app.forum.id, talk.id, {
    ...methodsTalk, title: 'Corrected title', expectedEditedAt: null,
  }, app.now)
  assert.ok(edited.ok)
  app.setTime('2026-12-18T16:00:00Z')
  await app.emails.run()
  assert.match(app.messages[0].message.text, /Corrected title/)
  assert.ok(app.messages[0].message.text.includes(sessionPath(app.forum.slug, talk.slug)))

  app.setTime('2026-12-19T12:00:00Z')
  assert.ok((await editTalk(app.persistence.sessions, alice, app.forum.id, talk.id, {
    ...methodsTalk, title: 'Another revision', expectedEditedAt: edited.value.editedAt ?? null,
  }, app.now)).ok)
  app.setTime('2026-12-19T16:00:00Z')
  await app.emails.run()
  assert.equal(app.messages.length, 1)
})

test('unsubscribing after a temporary failure cancels its retry while another forum can send', async t => {
  const app = await givenEmailSubscriptions()
  t.after(() => app.store.close())
  await app.subscribe()
  await app.subscribe(charlie, app.secondForum.id)
  app.setTime('2026-12-18T12:00:00Z')
  await app.publish('First talk')
  app.setTime('2026-12-18T16:00:00Z')
  await app.emails.run()
  const token = tokenFrom('/email/forum/unsubscribe', app.messages[0].message.text)

  app.setTime('2026-12-19T12:00:00Z')
  await app.publish('Retry candidate')
  app.setTime('2026-12-19T16:00:00Z')
  app.outcomes.push({ status: 'temporary' })
  await app.emails.run()
  assert.equal(app.messages.length, 2)
  app.emails.unsubscribe(token)
  await app.publish('Other forum to deliver', app.secondForum)

  app.setTime('2026-12-20T16:00:00Z')
  await app.emails.run()
  assert.equal(app.messages.length, 3)
  assert.match(app.messages[2].message.text, /Other forum/)
})

test('overlapping worker runs keep one handoff while verified acceptance can arrive first', async t => {
  let markBegun!: () => void
  const begun = new Promise<void>(resolve => { markBegun = resolve })
  let finishHandoff!: () => void
  const finish = new Promise<void>(resolve => { finishHandoff = resolve })
  const app = await givenEmailSubscriptions(async () => {
    markBegun()
    await finish
  })
  t.after(() => app.store.close())
  await app.subscribe()
  app.setTime('2026-12-18T12:00:00Z')
  await app.publish('The only handoff')
  app.setTime('2026-12-18T16:00:00Z')
  app.outcomes.push({ status: 'unknown' })
  const firstRun = app.emails.run()
  await begun

  try {
    await app.emails.run()
    assert.equal(app.messages.length, 1)
    app.emails.recordFeedback({
      id: 'accepted-early', kind: 'accepted', providerMessageId: 'provider-accepted', key: app.messages[0].message.key,
    })
  } finally {
    finishHandoff()
    await firstRun
  }

  app.setTime('2026-12-19T16:00:00Z')
  await app.emails.run()
  assert.equal(app.messages.length, 1)
})

test('reopening the outbox retains the exact payload and key of an interrupted handoff', async t => {
  const folder = mkdtempSync(join(tmpdir(), 'open-forum-mail-'))
  const path = join(folder, 'mail.sqlite')
  const { persistence, givenForum, givenTalk } = forumPublicationFixture()
  const forum = await givenForum()
  let time = new Date('2026-12-18T09:00:00Z')
  const now = () => time
  let store = createForumEmailStore(path)
  t.after(() => {
    store.close()
    rmSync(folder, { recursive: true, force: true })
  })
  const configuration = { ...persistence, origin, from: 'Forum <forum@example.org>', replyTo: 'help@example.org', postalAddress: 'Address', now }
  const attempts: ForumEmailMessage[] = []
  const emails = createForumEmails({
    ...configuration, store,
    sender: {
      async send(message) {
        attempts.push(message)
        throw new Error('The provider connection closed')
      },
    },
  })
  await subscribeToForumEmails(persistence.forums, emails, forum.id, charlie, now)
  await givenTalk(forum, methodsTalk, '2026-12-18T12:00:00Z')
  time = new Date('2026-12-18T16:00:00Z')
  await emails.run()
  assert.equal(attempts.length, 1)
  store.close()

  store = createForumEmailStore(path)
  const restarted = createForumEmails({
    ...configuration, store, from: 'New sender <new@example.org>',
    sender: {
      async send(message) {
        attempts.push(message)
        return { status: 'accepted', providerMessageId: 'accepted-after-restart' }
      },
    },
  })
  time = new Date('2026-12-18T16:10:00Z')
  await restarted.run()
  assert.deepEqual(attempts, [attempts[0], attempts[0]])
})

test('a catch-up acceptance counts toward the actual UTC day even after a confirmed rejoin', async t => {
  const app = await givenEmailSubscriptions()
  t.after(() => app.store.close())
  await app.subscribe()
  app.setTime('2026-12-18T12:00:00Z')
  await app.publish('Eligible in the missed period')
  app.setTime('2026-12-19T14:00:00Z')
  await app.emails.run()
  assert.equal(app.messages.length, 1)
  app.emails.unsubscribe(tokenFrom('/email/forum/unsubscribe', app.messages[0].message.text))
  await app.subscribe()
  await app.emails.run()
  const rejoin = tokenFrom('/email/forum/rejoin', app.messages[1].message.text)
  assert.ok(app.emails.confirmRejoin(rejoin))

  app.setTime('2026-12-19T15:00:00Z')
  await app.publish('Eligible after rejoin')
  app.setTime('2026-12-19T16:00:00Z')
  await app.emails.run()
  assert.equal(app.messages.length, 2)

  app.setTime('2026-12-20T16:00:00Z')
  await app.emails.run()
  assert.equal(app.messages.length, 3)
  assert.match(app.messages[2].message.text, /Eligible after rejoin/)
})

test('terminal rejection carries sessions forward and uncertain rejection holds the original key', async t => {
  const app = await givenEmailSubscriptions()
  t.after(() => app.store.close())
  const notices: string[] = []
  const emails = createForumEmails({
    ...app.configuration, onHeld: () => notices.push('held'), onRejected: () => notices.push('rejected'),
  })
  await app.subscribe()
  await app.subscribe(dana)
  app.setTime('2026-12-18T12:00:00Z')
  await app.publish('A report to send')
  app.setTime('2026-12-18T16:00:00Z')
  app.outcomes.push({ status: 'rejected' }, { status: 'unknown' }, { status: 'temporary' }, { status: 'rejected' })
  await emails.run()
  assert.deepEqual(notices, ['rejected'])

  app.setTime('2026-12-18T16:02:00Z')
  await emails.run({ prepareDigests: false })
  app.setTime('2026-12-18T16:04:00Z')
  await emails.run()
  assert.deepEqual(notices, ['rejected', 'held'])
  assert.deepEqual(app.messages.slice(1, 4), Array(3).fill(app.messages[1]))

  app.setTime('2026-12-19T16:00:00Z')
  await emails.run()
  assert.equal(app.messages.length, 5)
  assert.equal(app.messages[4].message.to, charlie)
  assert.notEqual(app.messages[4].message.key, app.messages[0].message.key)
})

test('a held outcome freezes retries immediately and verified acceptance resolves it', async t => {
  const app = await givenEmailSubscriptions()
  t.after(() => app.store.close())
  await app.subscribe()
  app.setTime('2026-12-18T12:00:00Z')
  await app.publish('Held by the provider')
  app.setTime('2026-12-18T16:00:00Z')
  app.outcomes.push({ status: 'held' })
  await app.emails.run()
  app.setTime('2026-12-18T17:00:00Z')
  await app.emails.run()
  assert.equal(app.messages.length, 1)

  app.emails.recordFeedback({
    id: 'created', kind: 'accepted', key: app.messages[0].message.key, providerMessageId: 'reconciled',
    acceptedAt: '2026-12-18T16:00:00.000Z',
  })
  app.emails.recordFeedback({
    id: 'created-confirmed', kind: 'accepted', providerMessageId: 'reconciled',
    acceptedAt: '2026-12-18T16:00:00.000Z',
  })
  app.setTime('2026-12-19T16:00:00Z')
  await app.emails.run()
  assert.equal(app.messages.length, 1)
})

test('a rejoin stopped by suppression cannot be preview-confirmed or retried', async t => {
  const app = await givenEmailSubscriptions()
  t.after(() => app.store.close())
  await app.subscribe()
  app.setTime('2026-12-18T12:00:00Z')
  await app.publish('First talk')
  app.setTime('2026-12-18T16:00:00Z')
  await app.emails.run()
  const stopToken = tokenFrom('/email/forum/unsubscribe', app.messages[0].message.text)
  app.emails.unsubscribe(stopToken)
  await app.subscribe()
  app.outcomes.push({ status: 'unknown' })
  await app.emails.run()
  const rejoin = tokenFrom('/email/forum/rejoin', app.messages[1].message.text)
  app.emails.recordFeedback({ id: 'bounce', kind: 'hard_bounce', providerMessageId: 'mail-1' })

  assert.ok(app.emails.readRejoinInfo(rejoin))
  assert.equal(app.emails.confirmRejoin(rejoin), null)
  app.setTime('2026-12-18T16:02:00Z')
  await app.emails.run()
  assert.equal(app.messages.length, 2)
})

test('a temporarily incomplete read projection cannot change a prepared digest', async t => {
  const app = await givenEmailSubscriptions()
  t.after(() => app.store.close())
  await app.subscribe()
  app.setTime('2026-12-18T12:00:00Z')
  await app.publish('Public session')
  app.setTime('2026-12-18T16:00:00Z')
  const withoutForums = createForumEmails({
    ...app.configuration, forumQueries: { async listForums() { return [] } },
  })
  await withoutForums.run()
  assert.equal(app.messages.length, 0)
  app.outcomes.push({ status: 'temporary' })
  await app.emails.run()
  assert.equal(app.messages.length, 1)

  app.setTime('2026-12-18T16:02:00Z')
  const missing = createForumEmails({
    ...app.configuration, sessionQueries: { async listSessions() { return null } },
  })
  await missing.run({ prepareDigests: false })
  const incomplete = createForumEmails({
    ...app.configuration, sessionQueries: { async listSessions() { return [] } },
  })
  await incomplete.run({ prepareDigests: false })
  assert.equal(app.messages.length, 1)
  await app.emails.run()
  assert.deepEqual(app.messages[1], app.messages[0])
})

test('an opt-out racing the public read prevents preparation', async t => {
  const app = await givenEmailSubscriptions()
  t.after(() => app.store.close())
  await app.subscribe()
  app.setTime('2026-12-18T12:00:00Z')
  await app.publish('First talk')
  app.setTime('2026-12-18T16:00:00Z')
  await app.emails.run()
  const stop = tokenFrom('/email/forum/unsubscribe', app.messages[0].message.text)
  app.setTime('2026-12-19T12:00:00Z')
  await app.publish('Another talk')
  app.setTime('2026-12-19T16:00:00Z')
  const stoppedDuringRead = createForumEmails({
    ...app.configuration,
    sessionQueries: {
      async listSessions(forumId) {
        app.emails.unsubscribe(stop)
        return app.configuration.sessionQueries.listSessions(forumId)
      },
    },
  })
  await stoppedDuringRead.run()
  assert.equal(app.messages.length, 1)
})

test('independent workers ignore superseded claims and outcomes for a shared outbox', async t => {
  const app = await givenEmailSubscriptions()
  t.after(() => app.store.close())
  let markEntered!: () => void
  const entered = new Promise<void>(resolve => { markEntered = resolve })
  let release!: () => void
  const released = new Promise<void>(resolve => { release = resolve })
  const first = createForumEmails({
    ...app.configuration,
    sender: {
      async send() {
        markEntered()
        await released
        return { status: 'temporary' }
      },
    },
  })
  await app.subscribe()
  app.setTime('2026-12-18T12:00:00Z')
  await app.publish('Prepared once')
  app.setTime('2026-12-18T16:00:00Z')
  const firstRun = first.run()
  await entered

  try {
    app.setTime('2026-12-18T16:02:00Z')
    app.outcomes.push({ status: 'unknown' }, { status: 'unknown' })
    await app.emails.run({ prepareDigests: false })
  } finally {
    release()
    await firstRun
  }

  app.setTime('2026-12-18T16:05:00Z')
  const delayed = createForumEmails({
    ...app.configuration,
    sessionQueries: {
      async listSessions(forumId) {
        const sessions = await app.configuration.sessionQueries.listSessions(forumId)
        await app.emails.run({ prepareDigests: false })
        return sessions
      },
    },
  })
  await delayed.run({ prepareDigests: false })
  assert.equal(app.messages.length, 2)
  assert.deepEqual(app.messages[0], app.messages[1])
})
