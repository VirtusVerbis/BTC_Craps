import { describe, expect, it } from 'vitest'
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
  it('seasonScore subtracts top-ups', () => {
    expect(seasonScore(500_000_000, 100)).toBe(499_999_900)
  })

  it('equityForSeat uses purse after MCP hand', () => {
    expect(equityForSeat(seat(42))).toBe(42)
  })
})