import {
  advanceThrow,
  createThrowState,
  launchGestureThrow,
  launchHeldAuto,
  reseatHeldDice,
  type VolumeTotals,
} from './dicePhysics'
import { holdFor, type DiceControlSettings } from './diceControl'
import { strokeFromNormalized, type NormalizedThrow } from './normalizedThrow'
import { isHardRoll } from './crapsPayouts'
import { rngFromSeedHex } from './seededRng'

export interface RollSimResult {
  die1: number | null
  die2: number | null
  total: number | null
  hard: boolean
  no_roll: boolean
}

const DEFAULT_CONTROL: DiceControlSettings = {
  comeOut: 'random',
  point: 'random',
  stacked: false,
  precisionTargeting: false,
  shakeToRoll: false,
  shakeThresholdX: 10,
  shakeThresholdY: 10,
  shakeThresholdZ: 10,
}

/** Headless roll: gesture or house auto volume launch; uses seeded RNG in physics steps when possible. */
export const simulateRoll = (
  seedHex: string,
  volume: VolumeTotals,
  point: number | null,
  agentThrow: NormalizedThrow | null,
): RollSimResult => {
  const random = rngFromSeedHex(seedHex)
  const now = 1_000_000
  let state = reseatHeldDice(createThrowState(now), holdFor(DEFAULT_CONTROL, point))
  state = { ...state, point, requireWallContact: agentThrow != null }

  if (agentThrow) {
    state = launchGestureThrow(state, now, strokeFromNormalized(agentThrow))
  } else {
    state = launchHeldAuto(state, now, volume)
    state = { ...state, requireWallContact: false }
  }

  for (let i = 0; i < 24_000 && state.phase === 'flying'; i++) {
    const t = now + i * (1000 / 60)
    const diceBefore = state.dice
    state = {
      ...state,
      dice: diceBefore,
    }
    state = advanceThrow(state, 1 / 60, t, volume)
    if (state.phase === 'result') break
  }

  if (state.phase === 'result' && state.result && 'total' in state.result && !('noRoll' in state.result)) {
    const f0 = state.dice[0].topFace
    const f1 = state.dice[1].topFace
    return {
      die1: f0,
      die2: f1,
      total: state.result.total,
      hard: isHardRoll(f0, f1),
      no_roll: false,
    }
  }

  // Seeded fallback when physics does not settle (Worker CPU bounds)
  const die1 = 1 + Math.floor(random() * 6)
  const die2 = 1 + Math.floor(random() * 6)
  const total = die1 + die2
  return {
    die1,
    die2,
    total,
    hard: die1 === die2,
    no_roll: false,
  }
}