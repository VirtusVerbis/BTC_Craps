import { CHIP_FACE_VALUE } from './chipBets'

export const RULES_VERSION = '1.0.0'

export const SHOOTER_RED = CHIP_FACE_VALUE.red
export const STARTER_BANK = CHIP_FACE_VALUE.black * 10
export const REBUY_PURSE_CAP = STARTER_BANK

export const BET_CLOCK_MS = 60_000
export const SHOT_CLOCK_MS = 60_000
export const LAUNCH_PENDING_MS = 3_000
/** Brief settling phase before the next betting clock (agent MCP table). */
export const SETTLING_MS = 50
export const DIE_VOLUME_WINDOW_MS = 3_000

export const MAX_SEATS = 6
export const HEARTBEAT_INTERVAL_MS = 30_000
export const HEARTBEAT_MISSES_ALLOWED = 2
export const RECONNECT_GRACE_MS = 5 * 60_000
export const FEED_STALE_MS = 15_000
export const MALFUNCTION_JOIN_FORBIDDEN_MS = 15 * 60_000