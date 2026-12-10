import assert from 'node:assert/strict'
import { test } from 'node:test'
import { matchingTimeZones, resolveTimeZone, timeZones } from '../src/ui/timeZones.ts'

test('time zone search matches cities with spaces or underscores and ignores case', () => {
  assert.equal(matchingTimeZones('new york')[0], 'America/New_York')
  assert.equal(matchingTimeZones('LOS_ANGELES')[0], 'America/Los_Angeles')
  assert.equal(matchingTimeZones('america / new york')[0], 'America/New_York')
  assert.equal(matchingTimeZones('Kathmandu')[0], resolveTimeZone('Asia/Kathmandu'))
  assert.deepEqual(matchingTimeZones('wrong location'), [])
  assert.ok(timeZones.includes('UTC'))
  assert.ok(timeZones.includes('Pacific/Auckland'))
})

test('time zone search accepts identifiers and fixed offsets recognized by Intl', () => {
  const alias = new Intl.DateTimeFormat('en-GB', { timeZone: 'US/Eastern' }).resolvedOptions().timeZone
  assert.deepEqual(matchingTimeZones('us/eastern'), [alias])
  const buenosAires = resolveTimeZone('America/Argentina/Buenos_Aires')
  assert.ok(buenosAires && matchingTimeZones('Argentina').includes(buenosAires))
  assert.equal(resolveTimeZone('GMT+5:45'), '+05:45')
  assert.equal(resolveTimeZone('UTC-330'), '-03:30')
  assert.equal(resolveTimeZone('UTC+24'), undefined)
  assert.equal(resolveTimeZone('America/Not_A_City'), undefined)
})
