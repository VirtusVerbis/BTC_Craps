import {
  advanceThrow,
  createThrowState,
  launchGestureThrow,
  launchHeldAuto,
  randomSharedX,
  reseatHeldDice,
  type VolumeTotals,
} from './dicePhysics'
import { holdFor, type DiceControlSettings } from './diceControl'
import { strokeFromNormalized, type NormalizedThrow } from './normalizedThrow'
import { isHardRoll } from './crapsPayouts'
import { rngFromSeedHex } from './seededRng'
import { telemetryFromSettledState, type ThrowTelemetry } from './throwTelemetry'

export interface RollSimResult {
  die1: number | null
  die2: number | null
  total: number | null
  hard: boolean
  no_roll: boolean
  throw_telemetry: ThrowTelemetry | null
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

const emptyVolume: VolumeTotals = {
  binanceBuy: 0,
  binanceSell: 0,
  coinbaseBuy: 0,
  coinbaseSell: 0,
}

/** Headless roll: gesture or house auto volume launch; uses seeded RNG in physics steps when possible. */
export const simulateRoll = (
  seedHex: string,
  volume: VolumeTotals,
  point: number | null,
  agentThrow: NormalizedThrow | null,
): RollSimResult => {
  const random = rngFromSeedHex(seedHex)
  const vol = volume ?? emptyVolume
  const now = 1_000_000
  let state = reseatHeldDice(
    createThrowState(now, randomSharedX(random), random),
    holdFor(DEFAULT_CONTROL, point),
    random,
  )
  state = { ...state, point, requireWallContact: agentThrow != null }

  if (agentThrow) {
    state = launchGestureThrow(state, now, strokeFromNormalized(agentThrow))
  } else {
    state = launchHeldAuto(state, now, vol)
    state = { ...state, requireWallContact: false }
  }

  let simSteps = 0
  for (let i = 0; i < 24_000 && state.phase === 'flying'; i++) {
    simSteps = i + 1
    const t = now + i * (1000 / 60)
    const diceBefore = state.dice
    state = {
      ...state,
      dice: diceBefore,
    }
    state = advanceThrow(state, 1 / 60, t, vol, undefined, undefined, random)
    if (state.phase === 'result') break
  }

  const agentTelemetry = (): ThrowTelemetry | null =>
    agentThrow != null ? telemetryFromSettledState(state, simSteps) : null

  if (state.phase === 'result' && state.result && 'total' in state.result && !('noRoll' in state.result)) {
    const f0 = state.dice[0].topFace
    const f1 = state.dice[1].topFace
    return {
      die1: f0,
      die2: f1,
      total: state.result.total,
      hard: isHardRoll(f0, f1),
      no_roll: false,
      throw_telemetry: agentTelemetry(),
    }
  }

  if (state.phase === 'result' && state.result && 'noRoll' in state.result) {
    return {
      die1: null,
      die2: null,
      total: null,
      hard: false,
      no_roll: true,
      throw_telemetry: agentTelemetry(),
    }
  }

  // Seeded fallback when physics does not settle (Worker CPU bounds)
  const die1 = 1 + Math.floor(random() * 6)
  const die2 = 1 + Math.floor(random() * 6)
  const total = die1 + die2
  const fallbackTelemetry: ThrowTelemetry | null =
    agentThrow != null ? telemetryFromSettledState(state, simSteps) : null
  return {
    die1,
    die2,
    total,
    hard: die1 === die2,
    no_roll: false,
    throw_telemetry: fallbackTelemetry,
  }
}