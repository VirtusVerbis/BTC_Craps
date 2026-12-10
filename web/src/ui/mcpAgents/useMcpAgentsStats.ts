import { useCallback, useEffect, useRef, useState } from 'react'
import { MCP_AGENTS_POLL_MS, MCP_AGENTS_STATS_PATH } from './mcpAgentsConstants'
import type { McpAgentsStatsBundle } from './mcpAgentsTypes'

export type McpAgentsLoadState = 'idle' | 'loading' | 'ready' | 'error'

export const useMcpAgentsStats = (panelOpen: boolean) => {
  const [data, setData] = useState<McpAgentsStatsBundle | null>(null)
  const [state, setState] = useState<McpAgentsLoadState>('idle')
  const [error, setError] = useState<string | null>(null)
  const inflight = useRef(false)

  const load = useCallback(async () => {
    if (inflight.current) return
    inflight.current = true
    setState((s) => (s === 'ready' ? 'ready' : 'loading'))
    try {
      const res = await fetch(MCP_AGENTS_STATS_PATH)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const body = (await res.json()) as McpAgentsStatsBundle
      setData(body)
      setError(null)
      setState('ready')
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setState('error')
    } finally {
      inflight.current = false
    }
  }, [])

  useEffect(() => {
    if (!panelOpen) return
    void load()
    const id = window.setInterval(() => void load(), MCP_AGENTS_POLL_MS)
    return () => window.clearInterval(id)
  }, [panelOpen, load])

  return { data, state, error, reload: load }
}