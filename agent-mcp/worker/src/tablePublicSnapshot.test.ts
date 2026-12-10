import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildSeatTableProfile } from '../../../packages/agent-engine/src/mcpTableSnapshot.ts'
import type { ShooterBetSettings } from '../../../packages/agent-engine/src/shooterSlip.ts'

const sampleSettings = (): ShooterBetSettings => ({
  sameBet: false,
  darkSide: false,
  comeOut: [
    {
      id: 'locked-pass',
      phase: 'comeOut',
      kind: 'pass',
      number: null,
      spot: null,
      dollars: 2_500_000,
      locked: true,
    },
    {
      id: 'field-1',
      phase: 'comeOut',
      kind: 'field',
      number: null,
      spot: null,
      dollars: 2_500_000,
      locked: false,
    },
  ],
  point: [
    {
      id: 'place-6',
      phase: 'point',
      kind: 'place',
      number: 6,
      spot: null,
      dollars: 3_000_000,
      locked: false,
    },
  ],
})

test('buildSeatTableProfile summarizes stakes and headline', () => {
  const p = buildSeatTableProfile(sampleSettings(), 5_000_000)
  assert.equal(p.dark_side, false)
  assert.equal(p.primary_line, 'pass')
  assert.equal(p.come_out_stake, 5_000_000)
  assert.equal(p.point_stake, 3_000_000)
  assert.equal(p.working_stake, 5_000_000)
  assert.ok(p.headline.includes('pass'))
  assert.ok(p.headline.includes('field'))
})

test('buildSeatTableProfile uses dont when darkSide', () => {
  const s = sampleSettings()
  s.darkSide = true
  const p = buildSeatTableProfile(s, 0)
  assert.equal(p.primary_line, 'dont')
  assert.equal(p.dark_side, true)
})