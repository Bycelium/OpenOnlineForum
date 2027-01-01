import assert from 'node:assert/strict'
import { test } from 'node:test'
import { forumHue, forumHues } from '../../src/components/forum_hue.ts'

test('a forum keeps the same banner hue on every visit', () => {
  assert.equal(forumHue('mapping-the-ocean-floor'), forumHue('mapping-the-ocean-floor'))
})

test('every forum gets one of the banner hues', () => {
  for (const slug of ['mapping-the-ocean-floor', 'urban-bird-ecology', 'rethink-scientific-incentives', 'a', '']) {
    assert.ok(forumHues.includes(forumHue(slug)), slug)
  }
})

test('forums are spread across all the banner hues', () => {
  const used = new Set(Array.from({ length: 40 }, (_, index) => forumHue(`forum-${index}`)))

  assert.deepEqual([...used].sort(), [...forumHues].sort())
})

test('the demo forums have different hues', () => {
  assert.notEqual(forumHue('mapping-the-ocean-floor'), forumHue('urban-bird-ecology'))
})
