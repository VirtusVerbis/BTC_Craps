import { DIE_LAUNCH_SIZE_PX } from './diceConstants'
import { REFERENCE_WIDTH } from './referenceConstants'
import { clampLaunchX, type GestureStroke } from './gestureThrow'
import {
  GESTURE_SPEED_MIN_PX_PER_S,
  GESTURE_SPEED_NO_ROLL_PX_PER_S,
} from './diceConstants'

export interface NormalizedThrow {
  launchX: number
  power: number
  lean: number
}

/** Map agent MCP inputs (0..1) to browser-equivalent GestureStroke. */
export const strokeFromNormalized = (t: NormalizedThrow): GestureStroke => {
  const launchX = clampLaunchX(
    DIE_LAUNCH_SIZE_PX + t.launchX * (REFERENCE_WIDTH - 2 * DIE_LAUNCH_SIZE_PX),
  )
  const power = Math.min(1, Math.max(0, t.power))
  const speed =
    GESTURE_SPEED_MIN_PX_PER_S +
    power * (GESTURE_SPEED_NO_ROLL_PX_PER_S - GESTURE_SPEED_MIN_PX_PER_S)
  const lean = Math.min(1, Math.max(-1, t.lean))
  return { launchX, speed, lean }
}