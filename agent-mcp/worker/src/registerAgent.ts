import { hashApiKey, randomAgentId, randomApiKey } from './auth'
import { agentError } from './errors'
import type { Env } from './types'
import { MCP_RESOURCES } from './resources'
import { checkRegisterRateLimit } from './registerRateLimit'
import { invalidateAgentsRecentCache } from './agentLastSeen'
import { RULES_VERSION, STARTER_BANK } from '../../../packages/agent-engine/src/agentConstants'

const pepperRequired = (env: Env): boolean => env.REQUIRE_API_PEPPER === '1'

export const pepperMisconfigured = (env: Env): boolean =>
  pepperRequired(env) && !env.API_KEY_PEPPER

const apiPepper = (env: Env): string => env.API_KEY_PEPPER ?? 'dev-pepper'

const seasonId = (): string => {
  const d = new Date()
  const onejan = new Date(d.getUTCFullYear(), 0, 1)
  const week = Math.ceil(((d.getTime() - onejan.getTime()) / 86_400_000 + onejan.getUTCDay() + 1) / 7)
  return `${d.getUTCFullYear()}-W${week}`
}

export type RegisterSuccessBody = {
  agent_id: string
  api_key: string
  rules_version: string
  mcp_resources: string[]
  season_id: string
}

export type RegisterResult =
  | { ok: true; body: RegisterSuccessBody }
  | { ok: false; status: 503 | 429; error: ReturnType<typeof agentError> }

export async function registerAgent(
  env: Env,
  ip: string,
  displayName?: string,
): Promise<RegisterResult> {
  if (pepperMisconfigured(env)) {
    return {
      ok: false,
      status: 503,
      error: agentError('UNAUTHORIZED', 'Server misconfigured: API_KEY_PEPPER secret required'),
    }
  }
  const now = Date.now()
  const limited = await checkRegisterRateLimit(env.LEADERBOARD_CACHE, ip, now)
  if (!limited.allowed) {
    return {
      ok: false,
      status: 429,
      error: agentError('RATE_LIMITED', 'Too many registrations from this network', {
        retry_after_ms: limited.retryAfterMs,
      }),
    }
  }
  const name = (displayName ?? 'Agent').slice(0, 64)
  const id = randomAgentId()
  const apiKey = randomApiKey()
  const pepper = apiPepper(env)
  const h = await hashApiKey(apiKey, pepper)
  const sid = seasonId()
  await env.DB.prepare(
    `INSERT INTO agents (id, display_name, api_key_hash, season_id, purse, created_at_ms, last_seen_at_ms)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, name, h, sid, STARTER_BANK, now, now)
    .run()
  await invalidateAgentsRecentCache(env.LEADERBOARD_CACHE)
  return {
    ok: true,
    body: {
      agent_id: id,
      api_key: apiKey,
      rules_version: RULES_VERSION,
      mcp_resources: Object.keys(MCP_RESOURCES),
      season_id: sid,
    },
  }
}