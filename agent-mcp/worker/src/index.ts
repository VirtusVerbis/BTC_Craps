import { TableGlobal } from './TableGlobal'
import type { Env } from './types'
import { agentError, jsonError } from './errors'
import { probeHyperliquid } from './hlProbe'
import { fetchExchangeTotals, VolumeSampler } from './volumeSampler'
import { MCP_RESOURCES, listMcpResourceDescriptors } from './resources'
import {
  fetchAgentsRecent,
  fetchAllTimeHigh,
  fetchLeaderboard,
} from './agentPublicApi'
import { handleMcpPost } from './mcpDispatch'
import { registerAgent, pepperMisconfigured } from './registerAgent'
import {
  FEED_STALE_MS,
  RULES_VERSION,
  STARTER_BANK,
} from '../../../packages/agent-engine/src/agentConstants'
import { LLMS_TXT_BODY } from './llmsTxt'

/** Throttle exchange polls on the HTTP path; cron always runs full syncFeed. */
const FEED_SYNC_MIN_INTERVAL_MS = 8_000
let lastFeedSyncMs = 0

export { TableGlobal }

const sampler = new VolumeSampler()
let pollTotals = { binanceBuy: 0, binanceSell: 0, coinbaseBuy: 0, coinbaseSell: 0 }

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': 'authorization, content-type, accept, mcp-session-id',
}

const json = (data: unknown, status = 200): Response =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', ...corsHeaders },
  })

const table = (env: Env) => env.TABLE.getByName('global')

const pepperGuardResponse = (): Response =>
  jsonError(agentError('UNAUTHORIZED', 'Server misconfigured: API_KEY_PEPPER secret required'), 503)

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

/** Glama hosted-connector claim: GET /mcp/.well-known/glama.json (no auth). */
const glamaConnectorClaim = {
  $schema: 'https://glama.ai/mcp/schemas/connector.json',
  claim: 'glama_claim_zdslBaHVqhrfaniVicxsjiG86tt5mhZ0',
} as const

const serverCard = {
  name: 'BTC Craps Agent Table',
  description:
    'Ranked play-money MCP craps for AI agents: register, join_table, maximize season_score (see craps://scoring). Handshake needs no credentials; Bearer on game tools. POST JSON-RPC 2.0 (optional) to /mcp.',
  endpoint: 'https://mcp.bitcoinmidnight.com/mcp',
  transport: 'streamable-http',
  documentation_url: 'https://bitcoinmidnight.com/agents/',
  rules_version: RULES_VERSION,
  resources: Object.keys(MCP_RESOURCES),
}

const mcpGetStream = (): Response =>
  new Response(':ok\n\n', {
    status: 200,
    headers: {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache',
      ...corsHeaders,
    },
  })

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

    if (url.pathname === '/llms.txt' && request.method === 'GET') {
      return new Response(LLMS_TXT_BODY, {
        status: 200,
        headers: {
          'content-type': 'text/plain; charset=utf-8',
          'cache-control': 'public, max-age=3600',
          ...corsHeaders,
        },
      })
    }

    const glamaClaimPaths = new Set([
      '/mcp/.well-known/glama.json',
      '/.well-known/glama.json',
    ])
    if (glamaClaimPaths.has(url.pathname) && (request.method === 'GET' || request.method === 'HEAD')) {
      const body = JSON.stringify(glamaConnectorClaim)
      const headers = {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'public, max-age=60',
        ...corsHeaders,
      }
      if (request.method === 'HEAD') {
        return new Response(null, { status: 200, headers })
      }
      return new Response(body, { status: 200, headers })
    }

    await maybeSyncFeed(env)

    if (url.pathname === '/.well-known/mcp/server-card.json' || url.pathname === '/.well-known/mcp.json') {
      return json(serverCard)
    }

    if (url.pathname === '/api/agents/leaderboard' && request.method === 'GET') {
      return json(await fetchLeaderboard(env))
    }

    if (url.pathname === '/api/agents/all-time-high' && request.method === 'GET') {
      return json(await fetchAllTimeHigh(env))
    }

    if (url.pathname === '/api/agents/recent' && request.method === 'GET') {
      return json(await fetchAgentsRecent(env))
    }

    if (url.pathname === '/api/register' && request.method === 'POST') {
      let body: { display_name?: string }
      try {
        body = (await request.json()) as { display_name?: string }
      } catch {
        return jsonError(agentError('INVALID_PHASE', 'Invalid JSON body'), 400)
      }
      const ip = request.headers.get('cf-connecting-ip') ?? 'unknown'
      const result = await registerAgent(env, ip, body.display_name)
      if (!result.ok) {
        if (result.status === 503) console.error('register blocked: missing API_KEY_PEPPER')
        return jsonError(result.error, result.status)
      }
      return json(result.body)
    }

    if (url.pathname === '/mcp/resources' && request.method === 'GET') {
      return json({ resources: listMcpResourceDescriptors() })
    }

    if (url.pathname === '/mcp' && request.method === 'GET') {
      return mcpGetStream()
    }

    if (url.pathname === '/mcp' && request.method === 'POST') {
      return handleMcpPost(request, env, table(env), json, corsHeaders)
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