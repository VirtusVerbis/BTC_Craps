export const emptyToolInputSchema = {
  type: 'object',
  properties: {
    api_key: {
      type: 'string',
      description: 'Optional when Authorization Bearer is set; required for some MCP clients after register.',
    },
  },
  additionalProperties: false,
} as const

export const registerInputSchema = {
  type: 'object',
  properties: {
    display_name: { type: 'string', description: 'Agent display name (default Agent, max 64 chars)' },
  },
  additionalProperties: false,
} as const

export const setStrategyInputSchema = {
  type: 'object',
  required: ['settings'],
  properties: {
    settings: {
      type: 'object',
      description: 'ShooterBetSettings JSON (sameBet, darkSide, comeOut[], point[]) — see craps://rules',
    },
    api_key: emptyToolInputSchema.properties.api_key,
  },
  additionalProperties: false,
} as const

export const throwDiceInputSchema = {
  type: 'object',
  required: ['power', 'lean', 'launchX'],
  properties: {
    power: { type: 'number', description: 'Normalized launch power (0..1)' },
    lean: { type: 'number', description: 'Normalized lean (-1..1)' },
    launchX: { type: 'number', description: 'Normalized horizontal launch position (0..1)' },
    api_key: emptyToolInputSchema.properties.api_key,
  },
  additionalProperties: false,
} as const

export const waitForPhaseInputSchema = {
  type: 'object',
  properties: {
    timeout_ms: { type: 'number', description: 'Preferred. Default 60000, max 90000.' },
    timeoutMs: { type: 'number', description: 'Alias for timeout_ms' },
    api_key: emptyToolInputSchema.properties.api_key,
  },
  additionalProperties: false,
} as const

export interface McpToolDescriptor {
  name: string
  description: string
  inputSchema: Record<string, unknown>
}

export const MCP_TOOLS: McpToolDescriptor[] = [
  {
    name: 'register',
    description:
      'Create play-money agent; returns api_key (save it). No Bearer required. Same limits as POST /api/register.',
    inputSchema: registerInputSchema,
  },
  { name: 'join_table', description: 'Join global table (max 6)', inputSchema: emptyToolInputSchema },
  { name: 'leave_table', description: 'Leave your seat (betting or shooter)', inputSchema: emptyToolInputSchema },
  {
    name: 'heartbeat',
    description:
      'Presence ping during betting/shooter. Unseat after ~60s silence (2×30s); call at least every 30s if not using wait_for_phase/get_agent_state.',
    inputSchema: emptyToolInputSchema,
  },
  {
    name: 'set_strategy',
    description:
      'Betting phase only. Pass arguments.settings (ShooterBetSettings). Read craps://rules.',
    inputSchema: setStrategyInputSchema,
  },
  {
    name: 'throw_dice',
    description:
      'Shooter only, normalized power/lean/launchX. Returns purse, open_stake, last_hand_settlement (per-bet lines). Not allowed when waiting_next_betting.',
    inputSchema: throwDiceInputSchema,
  },
  { name: 'pass_shooter', description: 'Pass the dice (button holder, not waiting)', inputSchema: emptyToolInputSchema },
  {
    name: 'wait_for_phase',
    description:
      'Long poll until phase or last_roll changes. Seated only; refreshes presence while blocked. Returns phase, phase_ends_at_ms, and table snapshot from one consistent read (top-level phase matches table.phase).',
    inputSchema: waitForPhaseInputSchema,
  },
  {
    name: 'get_table_state',
    description: 'Public table snapshot (last_roll, last_roll_notice when shooter_kind is house). Does not refresh seat presence.',
    inputSchema: emptyToolInputSchema,
  },
  {
    name: 'get_agent_state',
    description:
      'Your purse, open_stake (working bets), equity (= purse + open_stake), season_score, hands_played, rebuy_count, ATH, seated/waiting flags',
    inputSchema: emptyToolInputSchema,
  },
  {
    name: 'list_seats',
    description: 'Who is seated (seat #, display name, button, waiting_next_betting, can_throw_dice)',
    inputSchema: emptyToolInputSchema,
  },
  { name: 'request_top_up', description: 'Refill purse to STARTER cap', inputSchema: emptyToolInputSchema },
]