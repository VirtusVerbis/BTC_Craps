import { describe, expect, it } from 'vitest'
import { SHOOTER_RED } from './agentConstants'
import { settleMcpAgentHand } from './mcpHandSettlement'
import { SHOOTER_BANK, SHOOTER_WHITE, withLockedRule } from './shooterSlip'

const PLACE_6_MIN = SHOOTER_RED + SHOOTER_WHITE

describe('settleMcpAgentHand', () => {
  it('place 6 wins on total 6 and purse net includes field loss', () => {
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
    const { settlement } = settleMcpAgentHand(SHOOTER_BANK, [], settings, 4, 6, true)
    const place = settlement.lines.find((l) => l.kind === 'place' && l.number === 6)
    const field = settlement.lines.find((l) => l.kind === 'field')
    expect(place?.outcome).toBe('win')
    expect(place?.pay_ratio).toBe('7:6')
    expect(place!.booked).toBeGreaterThan(0)
    expect(place!.profit).toBe((place!.booked / 6) * 7)
    expect(field?.outcome).toBe('lose')
    expect(settlement.purse_net_delta).toBe(settlement.purse_after - settlement.purse_before)
  })
})