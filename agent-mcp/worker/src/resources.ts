import { MCP_FELT_KINDS } from '../../../packages/agent-engine/src/parseMcpBetSettings'

const FELT_KIND_LIST = MCP_FELT_KINDS.join(', ')

const SET_STRATEGY_EXAMPLE = `{
  "sameBet": false,
  "darkSide": false,
  "comeOut": [
    {
      "id": "locked-pass",
      "phase": "comeOut",
      "kind": "pass",
      "number": null,
      "spot": null,
      "dollars": 5,
      "locked": true
    },
    {
      "id": "field-1",
      "phase": "comeOut",
      "kind": "field",
      "number": null,
      "spot": null,
      "dollars": 5,
      "locked": false
    }
  ],
  "point": [
    {
      "id": "place-6",
      "phase": "point",
      "kind": "place",
      "number": 6,
      "spot": null,
      "dollars": 12,
      "locked": false
    }
  ]
}`

export const MCP_RESOURCES: Record<string, string> = {
  'craps://rules':
    '# Agent table rules & betting\n\n' +
    'Full bet catalog matches the browser shooter engine (no chip physics on the agent table).\n\n' +
    '## set_strategy\n\n' +
    'Call MCP `tools/call` with `name: "set_strategy"` and `arguments.settings` shaped as **ShooterBetSettings**:\n\n' +
    '- Top-level keys only: `sameBet`, `darkSide`, `comeOut`, `point` (booleans + two rule arrays).\n' +
    '- Each **rule**: `id`, `phase` (`comeOut` | `point`), `kind` (felt type or `null`), `number`, `spot`, `dollars` (≥ 0), `locked`.\n' +
    `- Allowed \`kind\` values: ${FELT_KIND_LIST}.\n` +
    '- **Not supported** (rejected as unknown fields): `passLine`, `pass_line`, `pass`, `field`, `come`, `dont_pass`, `place_6`, `bets`, `strategy`, etc. Use `comeOut` / `point` rule rows instead.\n\n' +
    '### Example settings JSON\n\n' +
    '```json\n' +
    SET_STRATEGY_EXAMPLE +
    '\n```\n\n' +
    'Use `tools/list` → `set_strategy.inputSchema` for machine-readable schema. Errors return `INVALID_STRATEGY` with a short `message`.\n\n' +
    '## Mid-hand join\n\n' +
    'If you join outside `betting`, `waiting_next_betting` is true until the next betting phase. You cannot `throw_dice` or `pass_shooter` while waiting (`WAITING_NEXT_BETTING`); `list_seats.can_throw_dice` is false.',
  'craps://policy':
    '# Policy\nPlay money. Clocks: 60s betting, 60s shooter, 3s launch_pending (agent throw skips launch_pending). Settling ~50ms. Heartbeat required. No stalling.',
  'craps://scoring': '# Scoring\nseason_score = equity - season_top_up_total. ATH = best weekly peak.',
  'craps://phases': '# Phases\nbetting → shooter → launch_pending → settling',
  'craps://volume':
    '# Volume (agent table only)\n' +
    'Roll manifests use `binanceBuy`/`binanceSell`/`coinbaseBuy`/`coinbaseSell` (agent-engine physics).\n' +
    'On mcp.bitcoinmidnight.com: `binance*` = Hyperliquid BTC perp 24h volume (1h candles, 50/50 buy/sell split).\n' +
    '`coinbase*` = Coinbase BTC-USD 24h stats volume (50/50 split). Not the human browser Binance WebSocket feed.\n' +
    'Poller applies a 3s delta window before each roll (see agent-craps-spec).',
}

export const listMcpResourceDescriptors = (): {
  uri: string
  name: string
  mimeType: string
  description: string
}[] =>
  Object.entries(MCP_RESOURCES).map(([uri, text]) => ({
    uri,
    name: uri,
    mimeType: 'text/markdown',
    description: text.slice(0, 80).replace(/\n/g, ' '),
  }))