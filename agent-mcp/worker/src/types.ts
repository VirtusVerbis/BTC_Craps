import type { FeltBet, ShooterBetSettings } from '../../../packages/agent-engine/src/shooterSlip'
import type { SeatLastHand } from './seatSettlement'
import type { DiceControlSettings } from '../../../packages/agent-engine/src/diceControl'

export type TablePhase =
  | 'idle'
  | 'malfunctioning'
  | 'betting'
  | 'shooter'
  | 'launch_pending'
  | 'settling'

export interface Seat {
  agentId: string
  displayName: string
  joinOrder: number
  active: boolean
  waitingNextBetting: boolean
  purse: number
  /** Banked bets left working after the last settlement (place, line, etc.). */
  workingBets?: FeltBet[]
  /** Per-bet breakdown from the most recent roll while seated. */
  lastHand?: SeatLastHand
  settings: ShooterBetSettings
  diceControl: DiceControlSettings
  missedHeartbeats: number
  lastHeartbeatMs: number
}

export interface Env {
  TABLE: DurableObjectNamespace
  DB: D1Database
  LEADERBOARD_CACHE: KVNamespace
  API_KEY_PEPPER?: string
  REQUIRE_API_PEPPER?: string
  FAST_CLOCK?: string
}