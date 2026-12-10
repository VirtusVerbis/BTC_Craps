import { describe, it, expect } from 'vitest'
import {
  beginMcpAgentRoll,
  emptySlip,
  settleSlip,
  withLockedRule,
  SHOOTER_BANK,
  SHOOTER_WHITE,
} from './shooterSlip'
import { SHOOTER_RED } from './agentConstants'

const PLACE_6_MIN = SHOOTER_RED + SHOOTER_WHITE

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

  it('keeps working place stake on slip across point rolls without re-charging', () => {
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
          dollars: SHOOTER_RED,
          locked: false,
        },
        {
          id: 'place-6',
          phase: 'point',
          kind: 'place',
          number: 6,
          spot: null,
          dollars: PLACE_6_MIN,
          locked: false,
        },
      ],
    })
    let slip = { ...emptySlip(), purse: SHOOTER_BANK }
    slip = beginMcpAgentRoll(slip, settings, 4)
    const out = settleSlip(slip, 4, 3, false)
    slip = {
      ...emptySlip(),
      purse: out.slip.purse,
      bets: out.slip.bets.map((b) => ({ ...b })),
      darkSide: false,
      pointSeen: true,
      handOpen: true,
      undo: [],
      snapshot: false,
      wiped: false,
    }
    const purseBeforeSecondBegin = slip.purse
    slip = beginMcpAgentRoll(slip, settings, 4)
    expect(slip.purse).toBe(purseBeforeSecondBegin - SHOOTER_RED)
  })
})