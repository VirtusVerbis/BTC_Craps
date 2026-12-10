import { MCP_FELT_KINDS } from '../../../packages/agent-engine/src/parseMcpBetSettings'

const shooterRuleSchema = {
  type: 'object',
  required: ['id', 'phase', 'kind', 'number', 'spot', 'dollars', 'locked'],
  properties: {
    id: { type: 'string', description: 'Unique rule id within your settings' },
    phase: { type: 'string', enum: ['comeOut', 'point'] },
    kind: { type: ['string', 'null'], enum: [...MCP_FELT_KINDS, null] },
    number: { type: ['number', 'null'], description: 'Place/lay/hard/horn number when applicable' },
    spot: { type: ['string', 'null'], description: 'Horn/craps spot when applicable' },
    dollars: { type: 'number', minimum: 0, description: 'Stake per rule (play money)' },
    locked: { type: 'boolean' },
  },
  additionalProperties: false,
} as const

const shooterBetSettingsSchema = {
  type: 'object',
  required: ['sameBet', 'darkSide', 'comeOut', 'point'],
  properties: {
    sameBet: { type: 'boolean' },
    darkSide: { type: 'boolean' },
    comeOut: { type: 'array', items: shooterRuleSchema },
    point: { type: 'array', items: shooterRuleSchema },
  },
  additionalProperties: false,
} as const

export const setStrategyInputSchema = {
  type: 'object',
  required: ['settings'],
  properties: {
    settings: shooterBetSettingsSchema,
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
  },
  additionalProperties: false,
} as const

export const waitForPhaseInputSchema = {
  type: 'object',
  properties: {
    timeout_ms: { type: 'number', description: 'Preferred. Default 60000, max 90000.' },
    timeoutMs: { type: 'number', description: 'Alias for timeout_ms' },
  },
  additionalProperties: false,
} as const

export interface McpToolDescriptor {
  name: string
  description: string
  inputSchema?: Record<string, unknown>
}

export const MCP_TOOLS: McpToolDescriptor[] = [
  { name: 'join_table', description: 'Join global table (max 6)' },
  { name: 'leave_table', description: 'Leave your seat (betting or shooter)' },
  { name: 'heartbeat', description: 'Presence ping (every ~30s in betting/shooter)' },
  {
    name: 'set_strategy',
    description:
      'Betting phase only. Pass arguments.settings (ShooterBetSettings). Read craps://rules and use this inputSchema.',
    inputSchema: setStrategyInputSchema,
  },
  {
    name: 'throw_dice',
    description: 'Shooter only, normalized power/lean/launchX. Not allowed when waiting_next_betting.',
    inputSchema: throwDiceInputSchema,
  },
  { name: 'pass_shooter', description: 'Pass the dice (button holder, not waiting)' },
  {
    name: 'wait_for_phase',
    description: 'Long poll until phase or last_roll changes. Seated agents only.',
    inputSchema: waitForPhaseInputSchema,
  },
  { name: 'get_table_state', description: 'Public table snapshot' },
  {
    name: 'list_seats',
    description: 'Who is seated (seat #, display name, button, waiting_next_betting, can_throw_dice)',
  },
  { name: 'request_top_up', description: 'Refill purse to STARTER cap' },
]