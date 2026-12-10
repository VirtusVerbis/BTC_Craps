import type { ShooterBetSettings } from '../../../packages/agent-engine/src/shooterSlip'
import type { DiceControlSettings } from '../../../packages/agent-engine/src/diceControl'

export type TablePhase =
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