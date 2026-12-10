import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { normalizeStoredAth } from './agentAthNormalize.ts'

const STARTER = 500_000_000

describe('normalizeStoredAth', () => {
  it('converts equity-scale legacy ATH and picks current season peak', () => {
    const legacyEquityAth = 504_500_000
    const purse = 526_500_000
    const topUp = 0
    assert.equal(normalizeStoredAth(legacyEquityAth, purse, topUp), 26_500_000)
  })

  it('keeps sub-starter ATH as season score', () => {
    assert.equal(normalizeStoredAth(4_500_000, STARTER + 4_500_000, 0), 4_500_000)
  })

  it('never returns negative', () => {
    assert.equal(normalizeStoredAth(0, STARTER, 0), 0)
  })
})