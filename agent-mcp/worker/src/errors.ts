import { RULES_VERSION } from '../../../packages/agent-engine/src/agentConstants'

export type ErrorCode =
  | 'UNAUTHORIZED'
  | 'TABLE_MALFUNCTIONING'
  | 'JOIN_FORBIDDEN'
  | 'TABLE_FULL'
  | 'BET_CLOCK_CLOSED'
  | 'SHOOTER_CLOCK_CLOSED'
  | 'NOT_SHOOTER'
  | 'RATE_LIMITED'
  | 'IN_FLIGHT'
  | 'TOP_UP_NOT_NEEDED'
  | 'INVALID_PHASE'
  | 'INVALID_STRATEGY'
  | 'INVALID_THROW'
  | 'ROLL_FAILED'
  | 'WAITING_NEXT_BETTING'

export interface AgentErrorBody {
  code: ErrorCode
  message: string
  phase?: string
  retry_after_ms?: number
  rules_version: string
}

export const agentError = (
  code: ErrorCode,
  message: string,
  extra: Partial<AgentErrorBody> = {},
): AgentErrorBody => ({
  code,
  message,
  rules_version: RULES_VERSION,
  ...extra,
})

export const jsonError = (body: AgentErrorBody, status = 400): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
  })