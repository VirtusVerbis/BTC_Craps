import { DIE_MIN_REACH_FRACTION } from './diceConstants'
import { stageMetrics, type ThrowState } from './dicePhysics'

const clampPct = (value: number, span: number): number => {
  if (!(span > 0) || !Number.isFinite(value)) return 0
  const n = (100 * value) / span
  return Math.round(Math.min(100, Math.max(0, n)) * 10) / 10
}

/** Final felt position: X is left rail to right rail, Z is near rail to back wall. */
export const restPercents = (
  state: ThrowState,
): {
  die1_x_pct: number
  die2_x_pct: number
  die1_z_pct: number
  die2_z_pct: number
} => {
  const metrics = stageMetrics()
  const left = state.dice[0]
  const right = state.dice[1]
  return {
    die1_x_pct: clampPct(left?.x ?? 0, metrics.width),
    die2_x_pct: clampPct(right?.x ?? 0, metrics.width),
    die1_z_pct: clampPct(left?.z ?? 0, metrics.wallZ),
    die2_z_pct: clampPct(right?.z ?? 0, metrics.wallZ),
  }
}

export type ThrowOutcome = 'valid' | 'no_roll' | 'sim_fallback'

export type NoRollReason = 'short' | 'missed_wall' | 'die_lost'

export interface ThrowTelemetry {
  outcome: ThrowOutcome
  no_roll_reason: NoRollReason | null
  wall_contact: boolean
  sim_steps: number
  physics_settled: boolean
  /** 0 = left rail, 100 = right rail. Final pose of die 1. */
  die1_x_pct: number
  /** 0 = left rail, 100 = right rail. Final pose of die 2. */
  die2_x_pct: number
  /** 0 = near rail, 100 = back wall. Final pose of die 1. */
  die1_z_pct: number
  /** 0 = near rail, 100 = back wall. Final pose of die 2. */
  die2_z_pct: number
}

const wallContactFor = (state: ThrowState): boolean => {
  const dice = state.dice
  if (!dice.every((die) => die.alive)) return false
  return dice.every((die) => die.hitBackWall)
}

/** Classify settled physics result (same rules as dicePhysics flying→result). */
export const classifySettledThrow = (state: ThrowState): {
  no_roll: boolean
  reason: NoRollReason | null
} => {
  const dice = state.dice
  if (dice.some((die) => !die.alive)) {
    return { no_roll: true, reason: 'die_lost' }
  }
  const metrics = stageMetrics()
  const tracking = state.reachTracked === true
  const reachZ: [number, number] = state.reachZ ?? [0, 0]
  const line = metrics.wallZ * DIE_MIN_REACH_FRACTION
  const short =
    !state.requireWallContact &&
    tracking &&
    dice.some((die, index) => die.alive && !die.hitBackWall && reachZ[index] < line)
  if (short) return { no_roll: true, reason: 'short' }
  const missedWall =
    state.requireWallContact && dice.some((die) => die.alive && !die.hitBackWall)
  if (missedWall) return { no_roll: true, reason: 'missed_wall' }
  return { no_roll: false, reason: null }
}

export const telemetryFromSettledState = (
  state: ThrowState,
  simSteps: number,
): ThrowTelemetry => {
  const physicsSettled = state.phase === 'result'
  const wall_contact = state.requireWallContact ? wallContactFor(state) : true
  const pose = restPercents(state)
  if (!physicsSettled) {
    return {
      outcome: 'sim_fallback',
      no_roll_reason: null,
      wall_contact,
      sim_steps: simSteps,
      physics_settled: false,
      ...pose,
    }
  }
  const hasNoRoll =
    state.result != null && typeof state.result === 'object' && 'noRoll' in state.result
  if (hasNoRoll) {
    const { reason } = classifySettledThrow(state)
    return {
      outcome: 'no_roll',
      no_roll_reason: reason,
      wall_contact,
      sim_steps: simSteps,
      physics_settled: true,
      ...pose,
    }
  }
  return {
    outcome: 'valid',
    no_roll_reason: null,
    wall_contact,
    sim_steps: simSteps,
    physics_settled: true,
    ...pose,
  }
}