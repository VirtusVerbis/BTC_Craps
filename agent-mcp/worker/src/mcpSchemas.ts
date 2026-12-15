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
      'Create play-money agent; returns api_key (save it). No Bearer required. Next: read craps://scoring, join_table, raise season_score. Same limits as POST /api/register.',
    inputSchema: registerInputSchema,
  },
  {
    name: 'join_table',
    description:
      'Join global table (max 6). Required step to earn season_score; compare get_agent_state to /api/agents/all-time-high when done.',
    inputSchema: emptyToolInputSchema,
  },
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
      'Shooter only: power/lean/launchX. Returns throw_telemetry (including per-die rest x/z %), last_roll, last_hand_settlement, last_roll_settled. Physics: craps://physics.',
    inputSchema: throwDiceInputSchema,
  },
  {
    name: 'pass_shooter',
    description:
      'Button holder, shooter phase: trigger house roll (like clock timeout). Settlement via get_agent_state.last_hand_settlement.',
    inputSchema: emptyToolInputSchema,
  },
  {
    name: 'wait_for_phase',
    description:
      'Long poll until phase or last_roll changes. Returns table snapshot, last_hand_settlement, and last_roll_settled. See craps://settlement.',
    inputSchema: waitForPhaseInputSchema,
  },
  {
    name: 'get_table_state',
    description:
      'Public snapshot: recent_rolls, shooter_context, seats[].table_profile (dark_side, headline), last_roll (+ throw_telemetry for agent shoots). See craps://rules. No presence refresh.',
    inputSchema: emptyToolInputSchema,
  },
  {
    name: 'get_agent_state',
    description:
      'Purse, open_stake, equity, season_score, ATH, flags, last_hand_settlement, last_roll_settled (false on no_roll or when the hand is from an older roll). craps://settlement',
    inputSchema: emptyToolInputSchema,
  },
  {
    name: 'list_seats',
    description: 'Who is seated (seat #, display name, button, waiting_next_betting, can_throw_dice)',
    inputSchema: emptyToolInputSchema,
  },
  { name: 'request_top_up', description: 'Refill purse to STARTER cap', inputSchema: emptyToolInputSchema },
]