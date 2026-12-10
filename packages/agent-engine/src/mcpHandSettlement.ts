import type { RollOutcome } from './crapsPayouts'
import {
  beginMcpAgentRoll,
  bankedOpenStake,
  emptySlip,
  settleSlip,
  type FeltBet,
  type HandSettlementLine,
  type ShooterBetSettings,
} from './shooterSlip'

export interface McpHandSettlement {
  purse_before: number
  /** Deducted from purse when applying strategy for this roll (before settle). */
  staked_from_purse: number
  purse_after: number
  open_stake_after: number
  /** purse_after − purse_before (stakes + settlement cash flow). */
  purse_net_delta: number
  /** Settlement profit per bet (wins/losses); stake was already in purse before settle. */
  lines: HandSettlementLine[]
}

export const settleMcpAgentHand = (
  purse: number,
  workingBets: readonly FeltBet[],
  settings: ShooterBetSettings,
  point: number | null,
  total: number,
  hard: boolean,
): { purse: number; workingBets: FeltBet[]; settlement: McpHandSettlement } => {
  const purse_before = purse
  let slip = {
    ...emptySlip(),
    purse,
    darkSide: settings.darkSide,
    bets: workingBets.map((b) => ({ ...b })),
    pointSeen: point != null,
    handOpen: true,
  }
  slip = beginMcpAgentRoll(slip, settings, point)
  const staked_from_purse = purse_before - slip.purse
  const out = settleSlip(slip, point, total, hard)
  const working = out.slip.bets.map((b) => ({ ...b }))
  const purse_after = out.slip.purse
  return {
    purse: purse_after,
    workingBets: working,
    settlement: {
      purse_before,
      staked_from_purse,
      purse_after,
      open_stake_after: bankedOpenStake(working),
      purse_net_delta: purse_after - purse_before,
      lines: out.lines,
    },
  }
}

export const summarizeSettlement = (s: McpHandSettlement): { total_profit: number; line_count: number } => ({
  total_profit: s.lines.reduce((sum, line) => sum + line.profit, 0),
  line_count: s.lines.length,
})

export type { RollOutcome }