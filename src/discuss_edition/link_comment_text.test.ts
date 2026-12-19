import assert from 'node:assert/strict'
import { test } from 'node:test'
import { linkCommentText } from './link_comment_text.ts'

test('links HTTP(S) suggestions and preserves the surrounding message', () => {
  const message = 'Try https://meet.example.org/room?a=1&b=2, or (http://backup.example.org/rooms/a_(b)).'
  const parts = linkCommentText(message)
  assert.equal(parts.map(part => part.text).join(''), message)
  assert.deepEqual(parts.filter(part => part.href), [
    { text: 'https://meet.example.org/room?a=1&b=2', href: 'https://meet.example.org/room?a=1&b=2' },
    { text: 'http://backup.example.org/rooms/a_(b)', href: 'http://backup.example.org/rooms/a_(b)' },
  ])
})

test('keeps unsafe and malformed suggestions as plain text', () => {
  const message = '<script>alert(1)</script> javascript:https://example.org ftp://example.org https:// https://name@example.org/ https://example.org\\host'
  assert.deepEqual(linkCommentText(message), [{ text: message }])
})
