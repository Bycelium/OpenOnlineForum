import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bookmarkReturnPath, bookmarkSignInIntent } from '../../src/app/bookmark_sign_in.ts'
import { parseForumPath, sessionPath, safeSignInReturnPath, signInReturnPath } from '../../src/app/paths.ts'
import type { Forum } from '../../src/domain/forum.ts'
import type { Talk } from '../../src/domain/talk.ts'
import { forumPublicationFixture } from '../support/forum_publication.ts'
import { openSessionLink } from '../support/public_links.ts'

function givenAnEmptySite() {
  const { persistence, givenForum, givenTalk } = forumPublicationFixture()

  return {
    givenForum,
    givenTalk,
    whenOpeningSignInFromSession(forum: Forum, session: Talk) {
      return new URL(signInReturnPath(sessionPath(forum.slug, session.slug)), 'https://forum.example.org')
    },
    async thenSignInKeepsThePublicSessionAddress(signIn: URL, forum: Forum, session: Talk) {
      assert.equal(signIn.pathname, '/sign-in')
      const returnTo = safeSignInReturnPath(signIn.searchParams.get('returnTo'))
      assert.equal(returnTo, '/caf%C3%A9/%E7%A0%94%E7%A9%B6')
      assert.equal(parseForumPath(returnTo), null)
      assert.deepEqual(await openSessionLink(persistence, returnTo), { forum, session })
    },
  }
}

test('sign-in from a public session preserves the exact Unicode return address', async () => {
  const fixture = givenAnEmptySite()
  const forum = await fixture.givenForum({ name: 'Café' })
  const session = await fixture.givenTalk(forum, {
    title: '研究', abstract: 'Compare research methods.', estimatedDurationMinutes: 15, presentationLanguage: '日本語',
  })

  const signIn = fixture.whenOpeningSignInFromSession(forum, session)

  await fixture.thenSignInKeepsThePublicSessionAddress(signIn, forum, session)
})

test('sign-in keeps participant destinations and falls back to the directory for other URLs', () => {
  for (const path of ['/', '/create-forum', '/garden-birds', '/garden-birds/propose', '/garden-birds/migration']) {
    assert.equal(safeSignInReturnPath(path), path)
  }
  assert.equal(safeSignInReturnPath('/東京/鳥'), '/%E6%9D%B1%E4%BA%AC/%E9%B3%A5')

  for (const path of [
    null,
    'https://elsewhere.example.org/a-forum',
    '//elsewhere.example.org/a-forum',
    '/\\elsewhere.example.org',
    '/%2Felsewhere',
    '/garden-birds/%2e%2e',
    '/garden-birds/propose?returnTo=/elsewhere',
    '/garden-birds#talk',
    '/garden-birds/propose\n',
    '/garden-birds%0A',
    '/sign-in',
    '/api/propose',
    '/demo/unsubscribe',
  ]) {
    assert.equal(safeSignInReturnPath(path), '/', String(path))
  }
})

test('the bookmark continuation leaves the public talk path intact and accepts a single opaque key', () => {
  const path = sessionPath('café', '研究')
  assert.equal(bookmarkReturnPath(path), path)
  const target = new URL(bookmarkReturnPath(path, 'test-key'), 'https://forum.example.org')
  assert.equal(target.pathname, path)
  assert.equal(bookmarkSignInIntent(target.hash), 'test-key')
  for (const invalid of ['', '#bookmark=', '#bookmark=abc&bookmark=def', '#bookmark=/forum/session']) {
    assert.equal(bookmarkSignInIntent(invalid), undefined)
  }
})
