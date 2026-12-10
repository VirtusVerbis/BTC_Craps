import type { ShooterBetSettings, ShooterRule } from './shooterSlip'

export const RECENT_ROLLS_MAX = 10

export interface RecentRollSummary {
  roll_id: string
  shot_at_ms: number
  shooter_display_name: string
  shooter_kind: 'house' | 'agent'
  dice_phase: 'comeOut' | 'point'
  point_before: number | null
  die1: number | null
  die2: number | null
  total: number | null
  hard: boolean
  no_roll: boolean
}

export interface SeatTableProfile {
  dark_side: boolean
  primary_line: 'pass' | 'dont'
  come_out_stake: number
  point_stake: number
  working_stake: number
  headline: string
}

const sumRuleDollars = (rules: ShooterRule[]): number =>
  rules.reduce((n, r) => (r.kind != null && r.dollars > 0 ? n + r.dollars : n), 0)

const ruleLabel = (r: ShooterRule): string | null => {
  if (r.kind == null || r.dollars <= 0) return null
  if (r.kind === 'place' || r.kind === 'lay' || r.kind === 'hard') {
    return r.number != null ? `${r.kind} ${r.number}` : r.kind
  }
  if (r.kind === 'hornNumber') {
    return r.number != null ? `horn ${r.number}` : 'horn'
  }
  return r.kind
}

const headlineFromRules = (settings: ShooterBetSettings): string => {
  const line = settings.darkSide ? 'dont' : 'pass'
  const extras: string[] = []
  for (const r of [...settings.comeOut, ...settings.point]) {
    const label = ruleLabel(r)
    if (label == null) continue
    if (label === 'pass' || label === 'dont') continue
    if (!extras.includes(label)) extras.push(label)
  }
  if (extras.length === 0) return line
  const shown = extras.slice(0, 2).join(' + ')
  if (extras.length <= 2) return `${line} + ${shown}`
  return `${line} + ${shown} (+${extras.length - 2} more)`
}

export const buildSeatTableProfile = (
  settings: ShooterBetSettings,
  workingStake: number,
): SeatTableProfile => ({
  dark_side: settings.darkSide,
  primary_line: settings.darkSide ? 'dont' : 'pass',
  come_out_stake: sumRuleDollars(settings.comeOut),
  point_stake: sumRuleDollars(settings.point),
  working_stake: workingStake,
  headline: headlineFromRules(settings),
})