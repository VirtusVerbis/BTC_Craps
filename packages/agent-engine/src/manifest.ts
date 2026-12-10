import { RULES_VERSION } from './agentConstants'
import type { ThrowTelemetry } from './throwTelemetry'

export interface VolumeSnapshot {
  binanceBuy: number
  binanceSell: number
  coinbaseBuy: number
  coinbaseSell: number
  sampledAtMs: number
}

export interface RollManifestPre {
  rules_version: string
  roll_id: string
  shot_at_ms: number
  volume: VolumeSnapshot
  phase: 'comeOut' | 'point'
  point: number | null
  shooter_kind: 'house' | 'agent'
  agent_throw?: { power: number; lean: number; launchX: number }
  dice_set_come_out: string
  dice_set_point: string
}

export interface RollManifest extends RollManifestPre {
  commit_hash: string
  seed_hex: string
  die1: number | null
  die2: number | null
  total: number | null
  hard: boolean
  no_roll: boolean
  /** Post-outcome observability; not included in commit_hash. */
  throw_telemetry?: ThrowTelemetry
}

const canonical = (pre: RollManifestPre): string =>
  JSON.stringify(pre, Object.keys(pre).sort())

export const commitHash = async (pre: RollManifestPre): Promise<string> => {
  const data = new TextEncoder().encode(canonical(pre))
  const buf = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const seedFromPre = async (pre: RollManifestPre): Promise<string> => {
  const input = `${pre.rules_version}|${pre.roll_id}|${canonical(pre)}`
  const data = new TextEncoder().encode(input)
  const buf = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

export const emptyManifestPre = (
  roll_id: string,
  shot_at_ms: number,
  volume: VolumeSnapshot,
): RollManifestPre => ({
  rules_version: RULES_VERSION,
  roll_id,
  shot_at_ms,
  volume,
  phase: 'comeOut',
  point: null,
  shooter_kind: 'house',
  dice_set_come_out: 'random',
  dice_set_point: 'random',
})