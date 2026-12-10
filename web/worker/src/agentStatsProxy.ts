const DEFAULT_MCP_ORIGIN = 'https://mcp.bitcoinmidnight.com'

const upstreamJson = async (res: Response): Promise<unknown> => {
  const text = await res.text()
  if (!text) return null
  return JSON.parse(text) as unknown
}

export const fetchAgentStatsBundle = async (mcpOrigin: string | undefined): Promise<Response> => {
  const base = (mcpOrigin ?? DEFAULT_MCP_ORIGIN).replace(/\/$/, '')
  const headers = { accept: 'application/json' }
  try {
    const [lbRes, athRes, recentRes] = await Promise.all([
      fetch(`${base}/api/agents/leaderboard`, { headers }),
      fetch(`${base}/api/agents/all-time-high`, { headers }),
      fetch(`${base}/api/agents/recent`, { headers }),
    ])
    if (!lbRes.ok || !athRes.ok || !recentRes.ok) {
      return new Response(
        JSON.stringify({
          error: 'upstream',
          leaderboard: lbRes.status,
          all_time_high: athRes.status,
          recent: recentRes.status,
        }),
        { status: 502, headers: { 'content-type': 'application/json; charset=utf-8' } },
      )
    }
    const [season_top, all_time_high, recent] = await Promise.all([
      upstreamJson(lbRes),
      upstreamJson(athRes),
      upstreamJson(recentRes),
    ])
    const body = JSON.stringify({
      fetched_at_ms: Date.now(),
      all_time_high,
      season_top,
      recent,
    })
    return new Response(body, {
      status: 200,
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'public, max-age=120',
      },
    })
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    return new Response(JSON.stringify({ error: 'fetch_failed', message }), {
      status: 502,
      headers: { 'content-type': 'application/json; charset=utf-8' },
    })
  }
}

export const isAgentStatsPath = (pathname: string): boolean =>
  pathname === '/agents/api/stats' || pathname === '/agents/api/stats/'