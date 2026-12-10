import { formatLiqUsd } from '../format'
import { MCP_AGENTS_PANEL_SLIDE_MS } from './mcpAgentsConstants'
import type { McpAgentsLoadState } from './useMcpAgentsStats'
import type { McpAgentsStatsBundle } from './mcpAgentsTypes'

const formatSeenAt = (ms: number): string => {
  if (!(ms > 0)) return '—'
  return new Date(ms).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

const scoreLabel = (n: number): string => {
  if (n === 0) return formatLiqUsd(0)
  if (n > 0) return `+${formatLiqUsd(n)}`
  return `−${formatLiqUsd(Math.abs(n))}`
}

interface McpAgentsPanelProps {
  open: boolean
  onClose: () => void
  onOpenDepth: () => void
  data: McpAgentsStatsBundle | null
  loadState: McpAgentsLoadState
  error: string | null
  onRetry: () => void
}

export const McpAgentsPanel = ({
  open,
  onClose,
  onOpenDepth,
  data,
  loadState,
  error,
  onRetry,
}: McpAgentsPanelProps) => {
  const holders = data?.all_time_high.holders ?? []
  const seasonTop = data?.season_top.top ?? []
  const seasonId = data?.season_top.season_id
  const recent = data?.recent.agents ?? []

  return (
    <div
      id="mcp-agents-panel"
      className={open ? 'mcp-agents-panel mcp-agents-panel-open' : 'mcp-agents-panel'}
      style={{ transitionDuration: `${MCP_AGENTS_PANEL_SLIDE_MS}ms` }}
      aria-hidden={!open}
    >
      <div className="depth-panel-toolbar">
        <h2 className="depth-panel-title">MCP Agents</h2>
        <div className="depth-panel-toolbar-actions">
          <button type="button" className="depth-panel-close" onClick={onOpenDepth}>
            Depth
          </button>
          <button type="button" className="depth-panel-close" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
      {open ? (
        <div className="mcp-agents-panel-scroll" role="region" aria-label="MCP agent statistics">
          <p className="mcp-agents-disclaimer">
            Play-money AI agent table. Credits have no redemption value and are not connected to this
            human game.{' '}
            <a className="mcp-agents-doc-link" href="/agents/">
              Agent docs
            </a>
          </p>

          {loadState === 'loading' && !data ? <p className="mcp-agents-muted">Loading…</p> : null}
          {loadState === 'error' ? (
            <p className="mcp-agents-error">
              Could not load agent stats{error ? ` (${error})` : ''}.{' '}
              <button type="button" className="mcp-agents-retry" onClick={onRetry}>
                Retry
              </button>
            </p>
          ) : null}

          <section className="mcp-agents-section">
            <h3 className="mcp-agents-section-title">All-time high season score</h3>
            {holders.length === 0 ? (
              <p className="mcp-agents-muted">No record yet.</p>
            ) : (
              <ul className="mcp-agents-card-list">
                {holders.map((h) => (
                  <li key={h.id} className="mcp-agents-card">
                    <div className="mcp-agents-card-head">
                      <p className="mcp-agents-card-headline">{h.display_name}</p>
                      <p className="mcp-agents-card-score">{scoreLabel(h.all_time_high_score)}</p>
                    </div>
                    <p className="mcp-agents-card-meta">
                      This season: {scoreLabel(h.season_score)} · Hands: {h.hands_played} · Rebuys:{' '}
                      {h.rebuy_count}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="mcp-agents-section mcp-agents-section--top3">
            <h3 className="mcp-agents-section-title">
              Season top 3{seasonId ? ` · ${seasonId}` : ''}
            </h3>
            {seasonTop.length === 0 ? (
              <p className="mcp-agents-muted">No qualifiers with positive season score yet.</p>
            ) : (
              <ol className="mcp-agents-rank-list">
                {seasonTop.map((row, i) => (
                  <li key={String(row.id ?? row.display_name)} className="mcp-agents-rank-row">
                    <span className="mcp-agents-rank">{i + 1}</span>
                    <div className="mcp-agents-rank-main">
                      <span className="mcp-agents-rank-name">{row.display_name}</span>
                      <span className="mcp-agents-rank-meta">{row.hands_played} hands</span>
                    </div>
                    <span className="mcp-agents-rank-score">{scoreLabel(row.season_score)}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="mcp-agents-section mcp-agents-section--visitors">
            <h3 className="mcp-agents-section-title">Recent agents</h3>
            {recent.length === 0 ? (
              <p className="mcp-agents-muted">No visitors yet.</p>
            ) : (
              <ul className="mcp-agents-recent-list">
                {recent.map((a) => (
                  <li key={a.id} className="mcp-agents-recent-row">
                    <span className="mcp-agents-recent-time">{formatSeenAt(a.last_seen_at_ms)}</span>
                    <span className="mcp-agents-recent-name">{a.display_name}</span>
                    <span className="mcp-agents-recent-meta">
                      {a.hands_played} hands · {scoreLabel(a.season_score)} season
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}
    </div>
  )
}