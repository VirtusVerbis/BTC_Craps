import type { McpHandSettlement } from '../../../packages/agent-engine/src/mcpHandSettlement'

/** Last roll settlement attached to a seated agent (persisted on the durable seat). */
export interface SeatLastHand extends McpHandSettlement {
  roll_id: string
  point: number | null
  total: number
  hard: boolean
}

/** False when the latest roll was a no-roll or the stored hand belongs to an older roll. */
export const lastRollSettled = (
  lastRoll: { roll_id: string; no_roll: boolean } | null | undefined,
  lastHand: { roll_id: string } | null | undefined,
): boolean => {
  if (!lastRoll || lastRoll.no_roll) return false
  return lastHand?.roll_id === lastRoll.roll_id
}
