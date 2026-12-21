import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isPlainLinkClick } from '../../src/app/link_click.ts'

test('intercept only ordinary activations of links that open in the current tab', () => {
  const click = {
    defaultPrevented: false, button: 0, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false,
    currentTarget: { target: '', hasAttribute: () => false },
  }
  assert.equal(isPlainLinkClick(click), true)
  assert.equal(isPlainLinkClick({ ...click, currentTarget: { ...click.currentTarget, target: '_SELF' } }), true)

  for (const changed of [
    { defaultPrevented: true }, { button: 1 }, { altKey: true }, { ctrlKey: true }, { metaKey: true }, { shiftKey: true },
    { currentTarget: { ...click.currentTarget, target: '_blank' } },
    { currentTarget: { ...click.currentTarget, hasAttribute: (name: string) => name === 'download' } },
  ]) {
    assert.equal(isPlainLinkClick({ ...click, ...changed }), false)
  }
})
