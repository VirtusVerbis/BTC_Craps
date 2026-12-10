import { test } from 'node:test'
import assert from 'node:assert/strict'
import { lastRollNotice, SEAT_PRESENCE_LIMIT_MS } from './tablePresence.ts'

test('SEAT_PRESENCE_LIMIT_MS is 60s (30s interval × 2 misses)', () => {
  assert.equal(SEAT_PRESENCE_LIMIT_MS, 60_000)
})

test('lastRollNotice for house rolls only', () => {
  assert.equal(lastRollNotice(undefined), undefined)
  assert.equal(lastRollNotice({ shooter_kind: 'agent' } as never), undefined)
  const msg = lastRollNotice({ shooter_kind: 'house' } as never)
  assert.ok(msg?.includes('auto-throw'))
})