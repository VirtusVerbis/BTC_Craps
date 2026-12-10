import { describe, expect, it } from 'vitest'
import { STARTER_BANK } from '../../../packages/agent-engine/src/agentConstants'
import { equityForSeat, seasonScore } from './agentStats'
import type { Seat } from './types'
import { defaultBetSettings } from '../../../packages/agent-engine/src/shooterSlip'
import { DEFAULT_DICE_CONTROL } from '../../../packages/agent-engine/src/diceControl'

const seat = (purse: number): Seat => ({
  agentId: 'a',
  displayName: 'A',
  joinOrder: 0,
  active: true,
  waitingNextBetting: false,
  purse,
  settings: defaultBetSettings(),
  diceControl: { ...DEFAULT_DICE_CONTROL },
  missedHeartbeats: 0,
  lastHeartbeatMs: 0,
})

describe('agentStats', () => {
  it('seasonScore is zero at starter with no top-ups', () => {
    expect(seasonScore(STARTER_BANK, 0)).toBe(0)
  })

  it('seasonScore subtracts top-ups and starter baseline', () => {
    expect(seasonScore(STARTER_BANK + 50, 100)).toBe(-50)
  })

  it('equityForSeat adds open working stake', () => {
    const s = seat(489_000_000)
    s.workingBets = [
      {
        id: 'place-6',
        kind: 'place',
        number: 6,
        spot: null,
        dollars: 3_000_000,
        preset: 3_000_000,
        banked: true,
      },
    ]
    expect(equityForSeat(s)).toBe(492_000_000)
  })
})