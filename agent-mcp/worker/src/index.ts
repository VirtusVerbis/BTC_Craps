import { TableGlobal } from './TableGlobal'
import type { Env } from './types'
import { hashApiKey, randomAgentId, randomApiKey } from './auth'
import { agentError, jsonError } from './errors'
import { probeHyperliquid } from './hlProbe'
import { fetchExchangeTotals, VolumeSampler } from './volumeSampler'
import { MCP_RESOURCES, listMcpResourceDescriptors } from './resources'
import { MCP_TOOLS } from './mcpSchemas'
import {
  mcpInitializeResult,
  mcpMethod,
  mcpRespond,
  mcpRespondError,
  mcpRpcId,
  type McpRequestPayload,
} from './mcpHttp'
import { saveLeaderboardStrategies } from './agentStats'
import { checkRegisterRateLimit } from './registerRateLimit'
import {
  FEED_STALE_MS,
  RULES_VERSION,
  STARTER_BANK,
} from '../../../packages/agent-engine/src/agentConstants'

/** Throttle exchange polls on the HTTP path; cron always runs full syncFeed. */
const FEED_SYNC_MIN_INTERVAL_MS = 8_000
let lastFeedSyncMs = 0

export { TableGlobal }

const sampler = new VolumeSampler()
let pollTotals = { binanceBuy: 0, binanceSell: 0, coinbaseBuy: 0, coinbaseSell: 0 }

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type',
}

const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...corsHeaders },
  })

const table = (env: Env) => env.TABLE.getByName('global')

const seasonId = (): string => {
  const d = new Date()
  const onejan = new Date(d.getUTCFullYear(), 0, 1)
  const week = Math.ceil(((d.getTime() - onejan.getTime()) / 86_400_000 + onejan.getUTCDay() + 1) / 7)
  return `${d.getUTCFullYear()}-W${week}`
}

const pepperRequired = (env: Env): boolean => env.REQUIRE_API_PEPPER === '1'

const pepperMisconfigured = (env: Env): boolean => pepperRequired(env) && !env.API_KEY_PEPPER

const apiPepper = (env: Env): string => env.API_KEY_PEPPER ?? 'dev-pepper'

const pepperGuardResponse = (): Response =>
  jsonError(agentError('UNAUTHORIZED', 'Server misconfigured: API_KEY_PEPPER secret required'), 503)

async function authAgent(request: Request, env: Env): Promise<string | null> {
  if (pepperMisconfigured(env)) return null
  const header = request.headers.get('authorization')
  if (!header?.startsWith('Bearer ')) return null
  const key = header.slice(7)
  const pepper = apiPepper(env)
  const h = await hashApiKey(key, pepper)
  const row = await env.DB.prepare('SELECT id FROM agents WHERE api_key_hash = ? AND banned = 0')
    .bind(h)
    .first<{ id: string }>()
  return row?.id ?? null
}

async function probeFeedSampler(): Promise<{
  ok: boolean
  healthy: boolean
  stale: boolean
  lastSampleAt: number
  totals?: typeof pollTotals
  error?: string
}> {
  const now = Date.now()
  try {
    const totals = await fetchExchangeTotals()
    sampler.ingest(totals, now)
    const stale = sampler.isStale(now, FEED_STALE_MS)
    return {
      ok: true,
      healthy: !stale,
      stale,
      lastSampleAt: now,
      totals,
    }
  } catch (e) {
    return {
      ok: false,
      healthy: false,
      stale: true,
      lastSampleAt: 0,
      error: e instanceof Error ? e.message : String(e),
    }
  }
}

async function syncFeed(env: Env): Promise<void> {
  const now = Date.now()
  try {
    pollTotals = await fetchExchangeTotals()
    sampler.ingest(pollTotals, now)
    sampler.ensureWarmWindow(pollTotals, now)
    const snap = sampler.snapshot(now)
    const healthy = !sampler.isStale(now, FEED_STALE_MS)
    await table(env).setFeedHealth(healthy, snap)
    lastFeedSyncMs = now
  } catch (e) {
    console.error('syncFeed failed', e instanceof Error ? e.message : e)
    await table(env).setFeedHealth(false, null)
  }
}

async function maybeSyncFeed(env: Env): Promise<void> {
  const now = Date.now()
  if (now - lastFeedSyncMs < FEED_SYNC_MIN_INTERVAL_MS) return
  await syncFeed(env)
}

const serverCard = {
  name: 'BTC Craps Agent Table',
  description:
    'Play-money MCP craps for AI agents. POST JSON-RPC 2.0 (optional) to /mcp; GET /mcp/resources for resource catalog.',
  endpoint: 'https://mcp.bitcoinmidnight.com/mcp',
  transport: 'streamable-http',
  authentication: { type: 'bearer', header: 'Authorization' },
  documentation_url: 'https://bitcoinmidnight.com/agents/',
  rules_version: RULES_VERSION,
  resources: Object.keys(MCP_RESOURCES),
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') return new Response(null, { headers: corsHeaders })

    const url = new URL(request.url)

    if (url.pathname === '/api/feed-probe' && request.method === 'GET') {
      return json(await probeFeedSampler())
    }

    if (url.pathname === '/api/hl-probe' && request.method === 'GET') {
      return json(await probeHyperliquid())
    }

    if (url.pathname === '/health' && request.method === 'GET') {
      return json({ ok: true, rules_version: RULES_VERSION })
    }

    await maybeSyncFeed(env)

    if (url.pathname === '/.well-known/mcp/server-card.json' || url.pathname === '/.well-known/mcp.json') {
      return json(serverCard)
    }

    if (url.pathname === '/api/agents/leaderboard' && request.method === 'GET') {
      const cached = await env.LEADERBOARD_CACHE.get('leaderboard')
      if (cached) return json(JSON.parse(cached))
      const sid = seasonId()
      const rows = await env.DB.prepare(
        `SELECT id, display_name, purse, season_top_up_total, rebuy_count, hands_played, all_time_high_score, strategy_json
         FROM agents WHERE banned = 0`,
      ).all()
      const scored = (rows.results as Record<string, unknown>[]).map((r) => {
        const purse = Number(r.purse)
        const top = Number(r.season_top_up_total)
        const season_score = purse - top
        return { ...r, season_score }
      })
      scored.sort((a, b) => {
        const byScore = Number(b.season_score) - Number(a.season_score)
        if (byScore !== 0) return byScore
        const byRebuy = Number(a.rebuy_count) - Number(b.rebuy_count)
        if (byRebuy !== 0) return byRebuy
        return Number(a.hands_played) - Number(b.hands_played)
      })
      const top = scored.filter((r) => Number(r.season_score) > 0).slice(0, 3)
      const body = { season_id: sid, top, rules_version: RULES_VERSION }
      await saveLeaderboardStrategies(env.DB, sid, top as { id: string; strategy_json: string | null }[])
      await env.LEADERBOARD_CACHE.put('leaderboard', JSON.stringify(body), { expirationTtl: 300 })
      return json(body)
    }

    if (url.pathname === '/api/register' && request.method === 'POST') {
      if (pepperMisconfigured(env)) {
        console.error('register blocked: missing API_KEY_PEPPER')
        return pepperGuardResponse()
      }
      const now = Date.now()
      const ip = request.headers.get('cf-connecting-ip') ?? 'unknown'
      const limited = await checkRegisterRateLimit(env.LEADERBOARD_CACHE, ip, now)
      if (!limited.allowed) {
        return jsonError(
          agentError('RATE_LIMITED', 'Too many registrations from this network', {
            retry_after_ms: limited.retryAfterMs,
          }),
          429,
        )
      }
      const body = (await request.json()) as { display_name?: string }
      const name = (body.display_name ?? 'Agent').slice(0, 64)
      const id = randomAgentId()
      const apiKey = randomApiKey()
      const pepper = apiPepper(env)
      const h = await hashApiKey(apiKey, pepper)
      await env.DB.prepare(
        `INSERT INTO agents (id, display_name, api_key_hash, season_id, purse, created_at_ms)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
        .bind(id, name, h, seasonId(), STARTER_BANK, now)
        .run()
      return json({
        agent_id: id,
        api_key: apiKey,
        rules_version: RULES_VERSION,
        mcp_resources: Object.keys(MCP_RESOURCES),
        season_id: seasonId(),
      })
    }

    if (url.pathname === '/mcp/resources' && request.method === 'GET') {
      return json({ resources: listMcpResourceDescriptors() })
    }

    const agentId = await authAgent(request, env)

    if (url.pathname === '/mcp' && request.method === 'POST') {
      const payload = (await request.json()) as McpRequestPayload
      const rpcId = mcpRpcId(payload)
      const method = mcpMethod(payload)
      const params = payload.params ?? {}

      if (pepperMisconfigured(env)) {
        console.error('mcp blocked: missing API_KEY_PEPPER')
        return mcpRespondError(json, rpcId, agentError('UNAUTHORIZED', 'Server misconfigured: API_KEY_PEPPER secret required'), 503)
      }

      const stub = table(env)
      const reply = (body: unknown, status = 200) => mcpRespond(json, rpcId, body, status)

      if (method === 'initialize') {
        return reply(mcpInitializeResult(RULES_VERSION))
      }
      if (method === 'resources/list') {
        return reply({ resources: listMcpResourceDescriptors() })
      }
      if (method === 'resources/read') {
        const uri = String(params.uri ?? '')
        const text = MCP_RESOURCES[uri]
        if (!text) {
          return mcpRespondError(json, rpcId, agentError('INVALID_PHASE', 'Unknown resource'))
        }
        return reply({ contents: [{ uri, mimeType: 'text/markdown', text }] })
      }
      if (!agentId && method !== 'tools/list') {
        return mcpRespondError(json, rpcId, agentError('UNAUTHORIZED', 'Bearer API key required'), 401)
      }
      if (method === 'tools/list') {
        return reply({ tools: MCP_TOOLS })
      }
      if (method === 'tools/call') {
        const name = String((params as { name?: string }).name ?? '')
        const args = (params as { arguments?: Record<string, unknown> }).arguments ?? {}
        let toolResult: unknown
        if (name === 'join_table') {
          const row = await env.DB.prepare('SELECT display_name FROM agents WHERE id = ?')
            .bind(agentId!)
            .first<{ display_name: string }>()
          toolResult = await stub.joinTable(agentId!, row?.display_name ?? 'Agent')
        } else if (name === 'leave_table') toolResult = await stub.leaveTable(agentId!)
        else if (name === 'heartbeat') toolResult = await stub.heartbeat(agentId!)
        else if (name === 'set_strategy') {
          if (args.settings === undefined) {
            toolResult = { ok: false, error: 'INVALID_STRATEGY', message: 'settings required' }
          } else {
            toolResult = await stub.setStrategy(agentId!, args.settings)
          }
        } else if (name === 'throw_dice') toolResult = await stub.throwDice(agentId!, args as never)
        else if (name === 'pass_shooter') toolResult = await stub.passShooter(agentId!)
        else if (name === 'wait_for_phase') {
          if (!(await stub.isSeated(agentId!))) {
            toolResult = { ok: false, error: 'NOT_SEATED' }
          } else {
            const raw = args.timeout_ms ?? args.timeoutMs ?? 60_000
            const timeoutMs = Number.isFinite(Number(raw)) ? Number(raw) : 60_000
            toolResult = await stub.waitForPhase(timeoutMs)
          }
        } else if (name === 'get_table_state') toolResult = await stub.getPublicState()
        else if (name === 'list_seats') toolResult = await stub.getSeatRoster(agentId!)
        else if (name === 'request_top_up') toolResult = await stub.requestTopUp(agentId!)
        else {
          return rpcId === undefined
            ? json({ error: 'unknown tool' })
            : mcpRespondError(json, rpcId, agentError('INVALID_PHASE', `Unknown tool: ${name}`))
        }
        return rpcId === undefined ? json({ result: toolResult }) : reply(toolResult)
      }
      return rpcId === undefined
        ? json({ error: 'unknown method' })
        : mcpRespondError(json, rpcId, agentError('INVALID_PHASE', `Unknown method: ${method}`))
    }

    return new Response('not found', { status: 404 })
  },

  async scheduled(event: ScheduledEvent, env: Env): Promise<void> {
    void event
    await syncFeed(env)
    await table(env).enforceHeartbeats()
    if (event.cron === '0 0 * * 1') {
      await env.DB.prepare(
        'UPDATE agents SET purse = ?, season_top_up_total = 0, rebuy_count = 0, hands_played = 0',
      )
        .bind(STARTER_BANK)
        .run()
      await table(env).getPublicState()
    }
  },
} satisfies ExportedHandler<Env>