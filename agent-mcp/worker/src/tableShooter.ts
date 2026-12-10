/** Casino points. Come-out 6 and 8 turn the puck on, same as 4, 5, 9, and 10. */
const COME_OUT_POINTS = new Set([4, 5, 6, 8, 9, 10])

export const shouldPassButton = (
  pointBefore: number | null,
  sim: { no_roll: boolean; total: number | null },
): boolean => pointBefore != null && !sim.no_roll && sim.total === 7

/** Next puck. A no-roll leaves the point where it was. */
export const nextTablePoint = (
  pointBefore: number | null,
  noRoll: boolean,
  total: number | null,
): number | null => {
  if (noRoll || total == null) return pointBefore
  if (pointBefore == null) return COME_OUT_POINTS.has(total) ? total : null
  if (total === 7 || total === pointBefore) return null
  return pointBefore
}

/** Rolls while the puck is on a number; the establishing roll does not count. */
export const nextRollsOnPoint = (
  pointBefore: number | null,
  pointAfter: number | null,
  noRoll: boolean,
  rollsOnPointBefore: number,
): number => {
  if (pointAfter == null) return 0
  if (pointBefore == null) return 0
  if (noRoll) return rollsOnPointBefore
  if (pointBefore === pointAfter) return rollsOnPointBefore + 1
  return 1
}

export interface ShooterSeatRef {
  agentId: string
  joinOrder: number
  active: boolean
}

const sortedActive = (seats: readonly ShooterSeatRef[]): ShooterSeatRef[] =>
  seats.filter((seat) => seat.active).sort((a, b) => a.joinOrder - b.joinOrder)

/**
 * Index of the button holder in join order.
 * If that player is gone, the next higher joinOrder, wrapping to the first seat.
 */
export const shooterIndexFor = (
  seats: readonly ShooterSeatRef[],
  shooterAgentId: string | null,
): number => {
  const active = sortedActive(seats)
  if (active.length === 0) return 0
  if (shooterAgentId == null) return 0
  const held = active.findIndex((seat) => seat.agentId === shooterAgentId)
  if (held >= 0) return held
  const departed = seats.find((seat) => seat.agentId === shooterAgentId)
  if (!departed) return 0
  const next = active.findIndex((seat) => seat.joinOrder > departed.joinOrder)
  return next >= 0 ? next : 0
}
