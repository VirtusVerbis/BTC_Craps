import { RULES_VERSION } from '../../../packages/agent-engine/src/agentConstants'
import { saveLeaderboardStrategies, seasonScore } from './agentStats'
import { athHoldersFingerprint, KV_ALL_TIME_HIGH } from './agentAthCache'
import { AGENTS_RECENT_KV_KEY } from './agentLastSeen'

export const KV_LEADERBOARD = 'leaderboard'
export { KV_ALL_TIME_HIGH }

export const LEADERBOARD_CACHE_TTL_SEC = 300
export const AGENTS_RECENT_CACHE_TTL_SEC = 600
/** Safety TTL when ATH invalidation is event-driven. */
export const ALL_TIME_HIGH_CACHE_TTL_SEC = 86_400

export const seasonId = (): string => {
  const d = new Date()
  const onejan = new Date(d.getUTCFullYear(), 0, 1)
  const week = Math.ceil(((d.getTime() - onejan.getTime()) / 86_400_000 + onejan.getUTCDay() + 1) / 7)
  return `${d.getUTCFullYear()}-W${week}`
}

type AgentRow = Record<string, unknown>

export interface LeaderboardBody {
  season_id: string
  top: AgentRow[]
  rules_version: string
}

export interface AllTimeHighHolder {
  id: string
  display_name: string
  all_time_high_score: number
  hands_played: number
  rebuy_count: number
  purse: number
  season_top_up_total: number
  season_score: number
}

export interface AllTimeHighBody {
  rules_version: string
  holders: AllTimeHighHolder[]
}

export interface AgentsRecentEntry {
  id: string
  display_name: string
  last_seen_at_ms: number
  created_at_ms: number
  hands_played: number
  season_score: number
}

export interface AgentsRecentBody {
  rules_version: string
  agents: AgentsRecentEntry[]
}

const rowToSeasonFields = (r: AgentRow) => {
  const purse = Number(r.purse)
  const top = Number(r.season_top_up_total)
  return { purse, season_top_up_total: top, season_score: seasonScore(purse, top) }
}

const compareSeasonRank = (a: AgentRow, b: AgentRow): number => {
  const byScore = Number(b.season_score) - Number(a.season_score)
  if (byScore !== 0) return byScore
  const byRebuy = Number(a.rebuy_count) - Number(b.rebuy_count)
  if (byRebuy !== 0) return byRebuy
  return Number(a.hands_played) - Number(b.hands_played)
}

const compareAthRank = (a: AgentRow, b: AgentRow): number => {
  const byAth = Number(b.all_time_high_score) - Number(a.all_time_high_score)
  if (byAth !== 0) return byAth
  const byRebuy = Number(a.rebuy_count) - Number(b.rebuy_count)
  if (byRebuy !== 0) return byRebuy
  return Number(a.hands_played) - Number(b.hands_played)
}

export async function buildLeaderboardBody(db: D1Database): Promise<LeaderboardBody> {
  const sid = seasonId()
  const rows = await db
    .prepare(
      `SELECT id, display_name, purse, season_top_up_total, rebuy_count, hands_played, all_time_high_score, strategy_json
       FROM agents WHERE banned = 0`,
    )
    .all()
  const scored = (rows.results as AgentRow[]).map((r) => ({
    ...r,
    ...rowToSeasonFields(r),
  }))
  scored.sort(compareSeasonRank)
  const top = scored.filter((r) => Number(r.season_score) > 0).slice(0, 3)
  await saveLeaderboardStrategies(
    db,
    sid,
    top as unknown as { id: string; strategy_json: string | null }[],
  )
  return { season_id: sid, top, rules_version: RULES_VERSION }
}

export async function buildAllTimeHighBody(db: D1Database): Promise<AllTimeHighBody> {
  const maxRow = await db
    .prepare(
      `SELECT MAX(all_time_high_score) AS max_ath FROM agents WHERE banned = 0 AND all_time_high_score > 0`,
    )
    .first<{ max_ath: number | null }>()
  const maxAth = maxRow?.max_ath ?? 0
  if (maxAth <= 0) {
    return { rules_version: RULES_VERSION, holders: [] }
  }
  const rows = await db
    .prepare(
      `SELECT id, display_name, purse, season_top_up_total, rebuy_count, hands_played, all_time_high_score
       FROM agents WHERE banned = 0 AND all_time_high_score = ?`,
    )
    .bind(maxAth)
    .all()
  const scored = (rows.results as AgentRow[]).map((r) => ({
    id: String(r.id),
    display_name: String(r.display_name),
    all_time_high_score: Number(r.all_time_high_score),
    hands_played: Number(r.hands_played),
    rebuy_count: Number(r.rebuy_count),
    ...rowToSeasonFields(r),
  }))
  scored.sort(compareAthRank)
  return { rules_version: RULES_VERSION, holders: scored }
}

export async function buildAgentsRecentBody(db: D1Database, limit = 10): Promise<AgentsRecentBody> {
  const rows = await db
    .prepare(
      `SELECT id, display_name, last_seen_at_ms, created_at_ms, hands_played, purse, season_top_up_total
       FROM agents WHERE banned = 0 AND last_seen_at_ms > 0
       ORDER BY last_seen_at_ms DESC
       LIMIT ?`,
    )
    .bind(limit)
    .all()
  const agents = (rows.results as AgentRow[]).map((r) => ({
    id: String(r.id),
    display_name: String(r.display_name),
    last_seen_at_ms: Number(r.last_seen_at_ms),
    created_at_ms: Number(r.created_at_ms),
    hands_played: Number(r.hands_played),
    season_score: seasonScore(Number(r.purse), Number(r.season_top_up_total)),
  }))
  return { rules_version: RULES_VERSION, agents }
}

export async function fetchLeaderboard(env: {
  DB: D1Database
  LEADERBOARD_CACHE: KVNamespace
}): Promise<LeaderboardBody> {
  const cached = await env.LEADERBOARD_CACHE.get(KV_LEADERBOARD)
  if (cached) return JSON.parse(cached) as LeaderboardBody
  const body = await buildLeaderboardBody(env.DB)
  await env.LEADERBOARD_CACHE.put(KV_LEADERBOARD, JSON.stringify(body), {
    expirationTtl: LEADERBOARD_CACHE_TTL_SEC,
  })
  return body
}

export async function fetchAllTimeHigh(env: {
  DB: D1Database
  LEADERBOARD_CACHE: KVNamespace
}): Promise<AllTimeHighBody> {
  const cached = await env.LEADERBOARD_CACHE.get(KV_ALL_TIME_HIGH)
  if (cached) return JSON.parse(cached) as AllTimeHighBody
  const body = await buildAllTimeHighBody(env.DB)
  await env.LEADERBOARD_CACHE.put(KV_ALL_TIME_HIGH, JSON.stringify(body), {
    expirationTtl: ALL_TIME_HIGH_CACHE_TTL_SEC,
  })
  return body
}

export async function fetchAgentsRecent(env: {
  DB: D1Database
  LEADERBOARD_CACHE: KVNamespace
}): Promise<AgentsRecentBody> {
  const cached = await env.LEADERBOARD_CACHE.get(AGENTS_RECENT_KV_KEY)
  if (cached) return JSON.parse(cached) as AgentsRecentBody
  const body = await buildAgentsRecentBody(env.DB)
  await env.LEADERBOARD_CACHE.put(AGENTS_RECENT_KV_KEY, JSON.stringify(body), {
    expirationTtl: AGENTS_RECENT_CACHE_TTL_SEC,
  })
  return body
}

/** Drop ATH KV when the global record (score + holder set) changes. */
export async function maybeInvalidateAllTimeHighCache(
  kv: KVNamespace,
  db: D1Database,
): Promise<void> {
  const cachedRaw = await kv.get(KV_ALL_TIME_HIGH)
  if (!cachedRaw) return
  const cached = JSON.parse(cachedRaw) as AllTimeHighBody
  const fresh = await buildAllTimeHighBody(db)
  if (athHoldersFingerprint(cached.holders) !== athHoldersFingerprint(fresh.holders)) {
    await kv.delete(KV_ALL_TIME_HIGH)
  }
}