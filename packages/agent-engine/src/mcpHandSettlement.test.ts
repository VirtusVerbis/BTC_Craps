import { describe, expect, it } from 'vitest'
import { SHOOTER_RED } from './agentConstants'
import { settleMcpAgentHand } from './mcpHandSettlement'
import { standardPayLabel } from './settlementPayLabels'
import { SHOOTER_BANK, SHOOTER_WHITE, withLockedRule } from './shooterSlip'
import type { FeltBet } from './shooterSlip'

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

  it('keeps point-only place through come-out (open stake, no reclaim refund)', () => {
    const settings = withLockedRule({
      sameBet: false,
      darkSide: false,
      comeOut: [
        {
          id: 'locked-pass',
          phase: 'comeOut',
          kind: 'pass',
          number: null,
          spot: null,
          dollars: SHOOTER_RED,
          locked: true,
        },
      ],
      point: [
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
    let workingBets: FeltBet[] = []
    let purse = SHOOTER_BANK
    let hand = settleMcpAgentHand(purse, workingBets, settings, 4, 5, false)
    purse = hand.purse
    workingBets = hand.workingBets
    hand = settleMcpAgentHand(purse, workingBets, settings, 4, 4, false)
    purse = hand.purse
    workingBets = hand.workingBets
    const stakeBefore = hand.settlement.open_stake_after
    hand = settleMcpAgentHand(purse, workingBets, settings, null, 11, false)
    expect(hand.settlement.staked_from_purse).toBeGreaterThanOrEqual(0)
    expect(hand.settlement.open_stake_after).toBeGreaterThanOrEqual(stakeBefore)
    expect(hand.workingBets.some((b) => b.kind === 'place' && b.number === 6)).toBe(true)
    const placeLine = hand.settlement.lines.find((l) => l.kind === 'place' && l.number === 6)
    expect(placeLine?.outcome).toBe('none')
    expect(placeLine?.stays_up).toBe(true)
  })

  it('labels pass odds and lay pay_ratio from table point and lay number', () => {
    expect(standardPayLabel('passOdds', null, 6)).toBe('6:5')
    expect(standardPayLabel('dontOdds', null, 6)).toBe('5:6')
    expect(standardPayLabel('lay', 4, null)).toBe('1:2')
  })
})