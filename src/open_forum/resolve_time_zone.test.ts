import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkInterval, parseUtcDateTime, resolveWallTime, wallTime } from '../time.ts'
import { matchingTimeZones, resolveTimeZone, timeZones } from './resolve_time_zone.ts'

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

test('viewer wall times handle a clock gap, both repeated instants, and fractional offsets', () => {
  assert.deepEqual(resolveWallTime('2026-03-08T02:15', 'America/New_York'), [])
  assert.deepEqual(resolveWallTime('2026-11-01T01:30', 'America/New_York'),
    ['2026-11-01T05:30:00.000Z', '2026-11-01T06:30:00.000Z'])
  assert.deepEqual(resolveWallTime('2026-04-05T01:45', 'Australia/Lord_Howe'),
    ['2026-04-04T14:45:00.000Z', '2026-04-04T15:15:00.000Z'])
  assert.equal(wallTime('2026-11-14T23:45:00.000Z', 'Asia/Kathmandu'), '2026-11-15T05:30')
})

test('organizer date fields resolve directly to valid UTC instants', () => {
  assert.equal(parseUtcDateTime('2026-03-08T02:15'), '2026-03-08T02:15:00.000Z')
  assert.equal(parseUtcDateTime('2028-02-29T23:45'), '2028-02-29T23:45:00.000Z')
  assert.equal(parseUtcDateTime('2026-02-29T00:00'), null)
  assert.equal(parseUtcDateTime('2026-11-14T24:00'), null)
  assert.equal(parseUtcDateTime('2026-11-14T15:00-05:00'), null)
  assert.throws(() => checkInterval({ start: '2026-11-14T15:00', end: '2026-11-14T16:00:00.000Z' }), /exact instants/)
})
