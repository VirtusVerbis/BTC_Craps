import { describe, expect, it } from 'vitest'
import { STARTER_BANK } from './agentConstants'
import { SHOOTER_BANK } from './shooterSlip'
import { strokeFromNormalized } from './normalizedThrow'
import { GESTURE_SPEED_MIN_PX_PER_S } from './diceConstants'

describe('agent-engine', () => {
  it('starter bank matches shooter slip', () => {
    expect(STARTER_BANK).toBe(SHOOTER_BANK)
    expect(STARTER_BANK).toBeGreaterThan(0)
  })

  it('normalized throw maps power 0 to min speed', () => {
    const stroke = strokeFromNormalized({ launchX: 0.5, power: 0, lean: 0 })
    expect(stroke.speed).toBe(GESTURE_SPEED_MIN_PX_PER_S)
  })
})