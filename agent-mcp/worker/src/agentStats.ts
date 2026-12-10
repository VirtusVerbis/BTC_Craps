import { STARTER_BANK } from '../../../packages/agent-engine/src/agentConstants'
import { invalidateAllTimeHighCache } from './agentAthCache'
import { bankedOpenStake } from '../../../packages/agent-engine/src/shooterSlip'
import type { Seat } from './types'

/** Net season P&L: equity minus rebuy grants and the weekly starter bank (0 = break-even vs fresh season). */
export const seasonScore = (equity: number, seasonTopUpTotal: number): number =>
  equity - seasonTopUpTotal - STARTER_BANK

export const openStakeForSeat = (seat: Seat): number => bankedOpenStake(seat.workingBets ?? [])

/** Purse plus banked chips still working on the felt (per agent-craps-spec). */
export const equityForSeat = (seat: Seat): number => seat.purse + openStakeForSeat(seat)

export interface AgentStatsPatch {
  purse?: number
  /** Season-score basis for ATH (defaults to purse). Use equity when open bets are working. */
  equityForAth?: number
  handsPlayedDelta?: number
  strategyJson?: string
  reconnectUntilMs?: number
  bumpAthFromPurse?: boolean
}

export async function persistAgentStats(
  db: D1Database,
  agentId: string,
  patch: AgentStatsPatch,
): Promise<void> {
  if (patch.purse != null && patch.bumpAthFromPurse) {
    const athBasis = patch.equityForAth ?? patch.purse
    await db
      .prepare(
        `UPDATE agents SET
          purse = ?,
          hands_played = hands_played + ?,
          all_time_high_score = MAX(
            all_time_high_score,
            ? - season_top_up_total - ?
          ),
          strategy_json = COALESCE(?, strategy_json),
          reconnect_until_ms = COALESCE(?, reconnect_until_ms)
         WHERE id = ?`,
      )
      .bind(
        patch.purse,
        patch.handsPlayedDelta ?? 0,
        athBasis,
        STARTER_BANK,
        patch.strategyJson ?? null,
        patch.reconnectUntilMs ?? null,
        agentId,
      )
      .run()
    return
  }

  if (patch.purse != null) {
    await db
      .prepare(
        `UPDATE agents SET
          purse = ?,
          hands_played = hands_played + ?,
          strategy_json = COALESCE(?, strategy_json),
          reconnect_until_ms = COALESCE(?, reconnect_until_ms)
         WHERE id = ?`,
      )
      .bind(
        patch.purse,
        patch.handsPlayedDelta ?? 0,
        patch.strategyJson ?? null,
        patch.reconnectUntilMs ?? null,
        agentId,
      )
      .run()
    return
  }

  if (patch.reconnectUntilMs != null) {
    await db
      .prepare('UPDATE agents SET reconnect_until_ms = ? WHERE id = ?')
      .bind(patch.reconnectUntilMs, agentId)
      .run()
    return
  }

  if (patch.strategyJson != null) {
    await db
      .prepare('UPDATE agents SET strategy_json = ? WHERE id = ?')
      .bind(patch.strategyJson, agentId)
      .run()
  }
}

export async function flushPurseAndAth(db: D1Database, agentId: string, purse: number): Promise<void> {
  await db
    .prepare(
      `UPDATE agents SET
        purse = ?,
        all_time_high_score = MAX(all_time_high_score, ? - season_top_up_total - ?)
       WHERE id = ?`,
    )
    .bind(purse, purse, STARTER_BANK, agentId)
    .run()
}

export async function loadAgentPurse(db: D1Database, agentId: string): Promise<number | null> {
  const row = await db.prepare('SELECT purse FROM agents WHERE id = ?').bind(agentId).first<{ purse: number }>()
  return row?.purse ?? null
}

/** Clears season leaderboard and ATH HTTP caches (same hand/settlement events). */
export async function invalidateLeaderboardCache(kv: KVNamespace): Promise<void> {
  await kv.delete('leaderboard')
  await invalidateAllTimeHighCache(kv)
}

export async function saveLeaderboardStrategies(
  db: D1Database,
  seasonId: string,
  top: { agent_id?: string; id?: string; strategy_json: string | null }[],
): Promise<void> {
  const now = Date.now()
  for (let rank = 0; rank < top.length; rank++) {
    const row = top[rank]!
    const agentId = String(row.agent_id ?? row.id ?? '')
    const strategy = row.strategy_json
    if (!agentId || !strategy) continue
    await db
      .prepare(
        `INSERT INTO leaderboard_strategies (season_id, rank, agent_id, strategy_json, updated_at_ms)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(season_id, rank) DO UPDATE SET
           agent_id = excluded.agent_id,
           strategy_json = excluded.strategy_json,
           updated_at_ms = excluded.updated_at_ms`,
      )
      .bind(seasonId, rank + 1, agentId, strategy, now)
      .run()
  }
}