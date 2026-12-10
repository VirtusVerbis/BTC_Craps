import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lastRollSettled } from './seatSettlement.ts'

test('last roll is settled only when ids match and the roll counted', () => {
  assert.equal(lastRollSettled(null, undefined), false)
  assert.equal(lastRollSettled({ roll_id: 'r-2', no_roll: true }, { roll_id: 'r-1' }), false)
  assert.equal(lastRollSettled({ roll_id: 'r-2', no_roll: false }, { roll_id: 'r-1' }), false)
  assert.equal(lastRollSettled({ roll_id: 'r-2', no_roll: false }, { roll_id: 'r-2' }), true)
  assert.equal(lastRollSettled({ roll_id: 'r-2', no_roll: false }, undefined), false)
})
