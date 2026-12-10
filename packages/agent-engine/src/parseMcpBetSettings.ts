import { STARTER_BANK } from './agentConstants'
import {
  SHOOTER_RULE_LIMIT,
  withLockedRule,
  type FeltKind,
  type ShooterBetSettings,
  type ShooterRule,
} from './shooterSlip'

const TOP_LEVEL_KEYS = new Set(['sameBet', 'darkSide', 'comeOut', 'point'])

export const MCP_FELT_KINDS = [
  'pass',
  'dont',
  'come',
  'dontCome',
  'field',
  'place',
  'lay',
  'hard',
  'hornNumber',
  'horn',
  'anySeven',
  'anyCraps',
  'eleven',
  'tall',
  'all',
  'small',
  'passOdds',
  'dontOdds',
  'comeOdds',
  'dontComeOdds',
] as const satisfies readonly FeltKind[]

const FELT_KINDS = new Set<FeltKind>(MCP_FELT_KINDS)

const parseRule = (value: unknown, list: string): ShooterRule | string => {
  if (!value || typeof value !== 'object') return `invalid rule in ${list}`
  const row = value as Record<string, unknown>
  if (typeof row.id !== 'string' || row.id.length === 0) return `rule id required in ${list}`
  if (row.phase !== 'comeOut' && row.phase !== 'point') return `rule phase in ${list}`
  if (typeof row.locked !== 'boolean') return `rule locked in ${list}`
  if (row.kind !== null && (typeof row.kind !== 'string' || !FELT_KINDS.has(row.kind as FeltKind))) {
    return `rule kind in ${list}`
  }
  if (row.number !== null && typeof row.number !== 'number') return `rule number in ${list}`
  if (row.spot !== null && typeof row.spot !== 'string') return `rule spot in ${list}`
  if (typeof row.dollars !== 'number' || !Number.isFinite(row.dollars) || row.dollars < 0) {
    return `rule dollars in ${list}`
  }
  if (!Number.isInteger(row.dollars)) return `rule dollars must be whole dollars in ${list}`
  if (row.dollars > STARTER_BANK) return `rule dollars over purse cap in ${list}`
  return {
    id: row.id,
    phase: row.phase,
    kind: row.kind as FeltKind | null,
    number: row.number as number | null,
    spot: row.spot as string | null,
    dollars: row.dollars,
    locked: row.locked,
  }
}

const parseRuleList = (value: unknown, name: string): ShooterRule[] | string => {
  if (!Array.isArray(value)) return `${name} must be an array`
  if (value.length > SHOOTER_RULE_LIMIT) return `${name} exceeds ${SHOOTER_RULE_LIMIT} rules`
  const out: ShooterRule[] = []
  for (const item of value) {
    const parsed = parseRule(item, name)
    if (typeof parsed === 'string') return parsed
    out.push(parsed)
  }
  return out
}

export type ParseMcpBetSettingsResult =
  | { ok: true; settings: ShooterBetSettings }
  | { ok: false; message: string }

export type ParseMcpBetSettingsOptions = {
  /** Max stake dollars for one roll in a phase (sum of active rules in comeOut or point). Defaults to STARTER_BANK. */
  purseCap?: number
}

const activeRuleDollarsSum = (rules: readonly ShooterRule[]): number =>
  rules.reduce((sum, rule) => (rule.kind != null ? sum + rule.dollars : sum), 0)

const validatePhaseStakeTotals = (
  settings: ShooterBetSettings,
  purseCap: number,
): string | null => {
  const comeOutTotal = activeRuleDollarsSum(settings.comeOut)
  if (comeOutTotal > purseCap) {
    return `comeOut stake total ${comeOutTotal} exceeds purse cap ${purseCap}`
  }
  const pointTotal = activeRuleDollarsSum(settings.point)
  if (pointTotal > purseCap) {
    return `point stake total ${pointTotal} exceeds purse cap ${purseCap}`
  }
  return null
}

export const parseMcpBetSettings = (
  raw: unknown,
  options: ParseMcpBetSettingsOptions = {},
): ParseMcpBetSettingsResult => {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, message: 'settings must be an object' }
  }
  const obj = raw as Record<string, unknown>
  for (const key of Object.keys(obj)) {
    if (!TOP_LEVEL_KEYS.has(key)) return { ok: false, message: `unknown field: ${key}` }
  }
  if (obj.sameBet !== undefined && typeof obj.sameBet !== 'boolean') {
    return { ok: false, message: 'sameBet must be boolean' }
  }
  if (obj.darkSide !== undefined && typeof obj.darkSide !== 'boolean') {
    return { ok: false, message: 'darkSide must be boolean' }
  }
  const comeOutRaw = obj.comeOut ?? []
  const pointRaw = obj.point ?? []
  const comeOut = parseRuleList(comeOutRaw, 'comeOut')
  if (typeof comeOut === 'string') return { ok: false, message: comeOut }
  const point = parseRuleList(pointRaw, 'point')
  if (typeof point === 'string') return { ok: false, message: point }

  const settings = withLockedRule({
    sameBet: obj.sameBet === true,
    darkSide: obj.darkSide === true,
    comeOut,
    point,
  })
  const purseCap =
    options.purseCap != null && Number.isFinite(options.purseCap)
      ? Math.floor(options.purseCap)
      : STARTER_BANK
  if (purseCap < 0) return { ok: false, message: 'invalid purse cap' }
  const stakeErr = validatePhaseStakeTotals(settings, purseCap)
  if (stakeErr) return { ok: false, message: stakeErr }
  return { ok: true, settings }
}