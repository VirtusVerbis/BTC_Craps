import type { McpHandSettlement } from '../../../packages/agent-engine/src/mcpHandSettlement'

/** Last roll settlement attached to a seated agent (persisted on the durable seat). */
export interface SeatLastHand extends McpHandSettlement {
  roll_id: string
  point: number | null
  total: number
  hard: boolean
}