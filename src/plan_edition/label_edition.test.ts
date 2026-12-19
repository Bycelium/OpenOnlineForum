import assert from 'node:assert/strict'
import test from 'node:test'
import { gathering } from '../../tests/fixtures/forum.ts'
import type { ForumEvent } from '../view_programme/model.ts'
import { editionDate, editionLabel } from './label_edition.ts'

function published(id: string, start: string, end: string): ForumEvent {
  return {
    ...gathering(), id, phase: 'booking',
    published: { slots: [], blocks: [{ id: 'open', kind: 'opening', title: 'Opening', start, end }] },
  }
}

test('published editions use the UTC opening month and year', () => {
  const edition = published('spring', '2027-03-01T00:00Z', '2027-03-01T00:30Z')
  assert.equal(editionLabel(edition), 'March 2027')

  const nextYear = published('winter', '2027-12-31T23:30Z', '2028-01-01T00:00Z')
  assert.equal(editionLabel(nextYear), 'December 2027')
  assert.equal(editionLabel({
    ...edition, phase: 'extension', draft: published('extra', '2027-04-01T11:00Z', '2027-04-01T12:00Z').published,
  }), 'March 2027')
})

test('same-month editions get a qualifier when it distinguishes their opening dates', () => {
  const first = published('first', '2027-03-10T00:00Z', '2027-03-10T00:30Z')
  const second = published('second', '2027-03-11T00:00Z', '2027-03-11T00:30Z')
  const third = published('third', '2027-03-21T00:00Z', '2027-03-21T00:30Z')
  const editions = [first, second, third]
  assert.deepEqual(editions.map(edition => editionLabel(edition, editions)), ['Early March 2027', 'Mid March 2027', 'Late March 2027'])

  const alsoEarly = published('early', '2027-03-02T00:00Z', '2027-03-02T00:30Z')
  const lastYear = published('old', '2026-03-21T00:00Z', '2026-03-21T00:30Z')
  const privateDraft: ForumEvent = { ...gathering(), phase: 'planning', planningStart: '2027-03-21T00:00Z' }
  assert.equal(editionLabel(first, [first, alsoEarly, lastYear, privateDraft]), 'March 2027')
})

test('draft labels follow actual schedule items, then the selected date, then the undated state', () => {
  const empty = gathering()
  assert.equal(editionLabel(empty), 'Draft · Date undecided')
  const chosen: ForumEvent = { ...empty, phase: 'planning', planningStart: '2027-03-18T14:00Z' }
  assert.equal(editionLabel(chosen), 'Draft for March 2027')
  assert.equal(editionDate(chosen), Date.parse(chosen.planningStart!))
  const revised = { ...chosen, draft: published('moved', '2027-04-21T14:00Z', '2027-04-21T14:30Z').published }
  assert.equal(editionDate(revised), Date.parse('2027-04-21T14:00Z'))
  assert.equal(editionLabel(revised), 'Draft for April 2027')
  const other = { ...chosen, id: 'another-draft', planningStart: '2027-04-01T14:00Z' }
  assert.equal(editionLabel(revised, [other]), 'Draft for late April 2027')
})
