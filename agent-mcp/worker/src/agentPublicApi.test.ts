import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { athHoldersFingerprint } from './agentAthCache.ts'

describe('agentAthCache', () => {
  it('athHoldersFingerprint changes when score or holder set changes', () => {
    const a = athHoldersFingerprint([{ id: 'x', all_time_high_score: 100 }])
    const b = athHoldersFingerprint([{ id: 'x', all_time_high_score: 101 }])
    const c = athHoldersFingerprint([{ id: 'y', all_time_high_score: 100 }])
    assert.notEqual(a, b)
    assert.notEqual(a, c)
    assert.equal(athHoldersFingerprint([{ id: 'x', all_time_high_score: 100 }]), a)
  })

  it('athHoldersFingerprint is stable for tied holders', () => {
    const holders = [
      { id: 'a', all_time_high_score: 50 },
      { id: 'b', all_time_high_score: 50 },
    ]
    assert.equal(athHoldersFingerprint(holders), athHoldersFingerprint(holders))
  })
})