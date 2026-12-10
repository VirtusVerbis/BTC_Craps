import { PRESENCE_TOUCH_INTERVAL_MS } from './tablePresence'

/** Throttle D1 writes for last_seen_at_ms (aligned with in-seat presence touches). */
export const LAST_SEEN_TOUCH_MS = PRESENCE_TOUCH_INTERVAL_MS

export async function touchAgentLastSeen(
  db: D1Database,
  agentId: string,
  nowMs: number,
  force = false,
): Promise<void> {
  if (force) {
    await db.prepare('UPDATE agents SET last_seen_at_ms = ? WHERE id = ?').bind(nowMs, agentId).run()
    return
  }
  await db
    .prepare(
      `UPDATE agents SET last_seen_at_ms = ?
       WHERE id = ?
         AND (? - last_seen_at_ms) >= ?`,
    )
    .bind(nowMs, agentId, nowMs, LAST_SEEN_TOUCH_MS)
    .run()
}

export async function invalidateAgentsRecentCache(kv: KVNamespace): Promise<void> {
  await kv.delete(AGENTS_RECENT_KV_KEY)
}

export const AGENTS_RECENT_KV_KEY = 'agents-recent'