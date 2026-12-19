import assert from 'node:assert/strict'
import test from 'node:test'
import type { ForumData } from './data.ts'
import type { ForumCommand } from './model.ts'
import { applyCommand, applyForumCommand, forumData, gathering } from '../../tests/fixtures/forum.ts'

test('participant commands bind ownership, interest and discussion to the current identity', () => {
  const original = forumData(gathering())
  const run = (data: ForumData, actorId: string | null, command: ForumCommand) => applyForumCommand(data, null, actorId, command)
  const submit: ForumCommand = { type: 'forum-submit', forumId: 'forum-forum', title: '  Open maps ', description: 'Field notes', format: 'workshop',
    speakerCredits: '  amy, ben, ben  ' }
  assert.throws(() => run(original, null, submit), /Sign in/)
  const submitted = run(original, 'amy', submit)
  const added = submitted.forums[0].sessions.at(-1)!
  assert.equal(added.title, 'Open maps')
  assert.equal(added.ownerId, 'amy')
  assert.equal(added.speakerCredits, 'amy, ben, ben')
  assert.deepEqual(added.interested, ['amy'])
  assert.equal(original.forums[0].sessions.length, 3)
  assert.equal(submitted.events[0].sessions.length, 0)
  const cmd = { type: 'forum-interest', forumId: 'forum-forum', sessionId: added.id, interested: true } as const
  assert.equal(run(submitted, 'amy', cmd), submitted)
  assert.equal(run(submitted, 'amy', { ...cmd, interested: false }), submitted)
  const interested = run(submitted, 'clara', cmd)
  assert.deepEqual(interested.forums[0].sessions.at(-1)!.interested, ['amy', 'clara'])
  assert.equal(run(interested, 'clara', cmd), interested)
  assert.deepEqual(run(interested, 'clara', { ...cmd, interested: false }).forums[0].sessions.at(-1)!.interested, ['amy'])
  const discussed = run(interested, 'ben', { type: 'forum-comment', forumId: 'forum-forum', sessionId: added.id, text: '   Count me in   ' })
  assert.equal(discussed.forums[0].sessions.at(-1)!.comments[0].personId, 'ben')
  assert.equal(discussed.forums[0].sessions.at(-1)!.comments[0].text, 'Count me in')
  assert.throws(() => applyCommand(original.events[0], 'amy', { type: 'begin-planning' }), /organizer/)
  assert.throws(() => run(original, 'amy', { type: 'forum-comment', forumId: 'forum-forum', sessionId: 'foreign', text: 'hello' }), /forum/)
})
