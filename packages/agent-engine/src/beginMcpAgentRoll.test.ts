import { describe, it, expect } from 'vitest'
import {
  beginMcpAgentRoll,
  emptySlip,
  settleSlip,
  withLockedRule,
  SHOOTER_BANK,
} from './shooterSlip'

describe('beginMcpAgentRoll', () => {
  it('places point-phase rules when sameBet is false', () => {
    const settings = withLockedRule({
      sameBet: false,
      darkSide: false,
      comeOut: [],
      point: [
        {
          id: 'field-p',
          phase: 'point',
          kind: 'field',
          number: null,
          spot: null,
          dollars: 1000,
          locked: false,
        },
        {
          id: 'a7-p',
          phase: 'point',
          kind: 'anySeven',
          number: null,
          spot: null,
          dollars: 500,
          locked: false,
        },
      ],
    })
    let slip = { ...emptySlip(), purse: SHOOTER_BANK }
    slip = beginMcpAgentRoll(slip, settings, 4)
    expect(slip.bets.length).toBeGreaterThan(0)
    expect(slip.purse).toBeLessThan(SHOOTER_BANK)
    const out = settleSlip(slip, 4, 5, false)
    expect(out.slip.purse).not.toBe(SHOOTER_BANK)
  })
})