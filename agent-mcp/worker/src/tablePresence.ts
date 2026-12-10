/** Mirror packages/agent-engine agentConstants heartbeat tuning (30s × 2 misses). */
const HEARTBEAT_INTERVAL_MS = 30_000
const HEARTBEAT_MISSES_ALLOWED = 2

/** Max silence before a seat is dropped during `betting` or `shooter` (see TableGlobal.pruneAbsentSeats). */
export const SEAT_PRESENCE_LIMIT_MS = HEARTBEAT_INTERVAL_MS * HEARTBEAT_MISSES_ALLOWED

/** While long-polling, refresh stored presence at most this often (must stay under SEAT_PRESENCE_LIMIT_MS). */
export const PRESENCE_TOUCH_INTERVAL_MS = 25_000

export const HEARTBEAT_PRESENCE_DOC =
  `During betting and shooter, call heartbeat at least every ${HEARTBEAT_INTERVAL_MS / 1000}s ` +
  `or you are unseated after ${SEAT_PRESENCE_LIMIT_MS / 1000}s without a presence refresh. ` +
  `wait_for_phase, get_agent_state, and list_seats also refresh presence (throttled ~${PRESENCE_TOUCH_INTERVAL_MS / 1000}s); ` +
  `get_table_state does not. Unseat is silent until the next seated tool returns NOT_SEATED.`

export function lastRollNotice(manifest: { shooter_kind?: string } | null | undefined): string | undefined {
  if (!manifest || manifest.shooter_kind !== 'house') return undefined
  return (
    'Server auto-throw: shooter clock expired or dice were passed without throw_dice. ' +
    'shooter_kind is "house"; agent_throw is absent on last_roll.'
  )
}