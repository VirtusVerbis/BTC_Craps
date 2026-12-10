import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  nextRollsOnPoint,
  nextTablePoint,
  shooterIndexFor,
  shouldPassButton,
  type ShooterSeatRef,
} from './tableShooter.ts'

const seat = (agentId: string, joinOrder: number, active = true): ShooterSeatRef => ({
  agentId,
  joinOrder,
  active,
})

test('button passes only on a seven-out', () => {
  assert.equal(shouldPassButton(null, { no_roll: false, total: 7 }), false)
  assert.equal(shouldPassButton(null, { no_roll: false, total: 6 }), false)
  assert.equal(shouldPassButton(4, { no_roll: false, total: 4 }), false)
  assert.equal(shouldPassButton(4, { no_roll: false, total: 5 }), false)
  assert.equal(shouldPassButton(4, { no_roll: true, total: null }), false)
  assert.equal(shouldPassButton(4, { no_roll: false, total: 7 }), true)
})

test('rolls on point exclude the establishing roll and freeze on no_roll', () => {
  assert.equal(nextRollsOnPoint(null, 6, false, 0), 0)
  assert.equal(nextRollsOnPoint(6, 6, false, 0), 1)
  assert.equal(nextRollsOnPoint(6, 6, false, 2), 3)
  assert.equal(nextRollsOnPoint(6, 6, true, 2), 2)
  assert.equal(nextRollsOnPoint(6, null, false, 4), 0)
})

test('come-out 6 and 8 establish the point; 7, 11, and craps do not', () => {
  for (const total of [4, 5, 6, 8, 9, 10]) {
    assert.equal(nextTablePoint(null, false, total), total)
  }
  for (const total of [2, 3, 7, 11, 12]) {
    assert.equal(nextTablePoint(null, false, total), null)
  }
  assert.equal(nextTablePoint(6, false, 6), null)
  assert.equal(nextTablePoint(6, false, 7), null)
  assert.equal(nextTablePoint(6, false, 9), 6)
  assert.equal(nextTablePoint(8, true, null), 8)
})

test('join and leave keep the button on the same player', () => {
  const held = [seat('a', 0), seat('b', 1), seat('c', 2)]
  assert.equal(shooterIndexFor(held, 'c'), 2)

  const joined = [...held, seat('d', 3)]
  assert.equal(shooterIndexFor(joined, 'c'), 2)

  const rejoined = [seat('a', 0), seat('b', 1, true), seat('c', 2)]
  assert.equal(shooterIndexFor(rejoined, 'c'), 2)

  const leftFront = [seat('a', 0, false), seat('b', 1), seat('c', 2)]
  assert.equal(shooterIndexFor(leftFront, 'c'), 1)

  const shooterLeft = [seat('a', 0), seat('b', 1), seat('c', 2, false)]
  assert.equal(shooterIndexFor(shooterLeft, 'c'), 0)

  const shooterLeftMiddle = [seat('a', 0), seat('b', 1, false), seat('c', 2)]
  assert.equal(shooterIndexFor(shooterLeftMiddle, 'b'), 1)
})
