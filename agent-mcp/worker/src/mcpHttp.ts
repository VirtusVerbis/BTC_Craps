import type { AgentErrorBody } from './errors'

export type McpRequestPayload = {
  jsonrpc?: string
  id?: string | number | null
  method?: string
  params?: Record<string, unknown>
}

export type McpRpcId = string | number | null | undefined

/** Newest first; negotiate picks newest version both sides support. */
export const SUPPORTED_PROTOCOL_VERSIONS = ['2025-03-26', '2024-11-05'] as const

export const DEFAULT_PROTOCOL_VERSION = '2024-11-05'

export const negotiateProtocolVersion = (clientOffer?: string): string => {
  if (!clientOffer) return DEFAULT_PROTOCOL_VERSION
  if ((SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(clientOffer)) return clientOffer
  return SUPPORTED_PROTOCOL_VERSIONS[0]
}

export const isMcpNotification = (method: string): boolean => method.startsWith('notifications/')

export const isHandshakeMethod = (method: string): boolean => {
  if (isMcpNotification(method)) return true
  return (
    method === 'initialize' ||
    method === 'ping' ||
    method === 'resources/list' ||
    method === 'resources/read' ||
    method === 'tools/list'
  )
}

export const useJsonRpcEnvelope = (payload: McpRequestPayload): boolean =>
  payload.jsonrpc === '2.0'

export const mcpMethod = (payload: McpRequestPayload): string => payload.method ?? ''

export const mcpRpcId = (payload: McpRequestPayload): McpRpcId =>
  useJsonRpcEnvelope(payload) ? payload.id : undefined

type JsonResponder = (data: unknown, status?: number) => Response

export const mcpRespond = (
  respond: JsonResponder,
  rpcId: McpRpcId,
  body: unknown,
  status = 200,
): Response => {
  if (rpcId === undefined) return respond(body, status)
  return respond({ jsonrpc: '2.0', id: rpcId ?? null, result: body }, status)
}

export const mcpRespondError = (
  respond: JsonResponder,
  rpcId: McpRpcId,
  body: AgentErrorBody,
  status = 400,
): Response => {
  if (rpcId === undefined) {
    return respond(body, status)
  }
  return respond(
    {
      jsonrpc: '2.0',
      id: rpcId ?? null,
      error: { code: -32000, message: body.message, data: body },
    },
    status,
  )
}

export const mcpRespondMethodNotFound = (respond: JsonResponder, rpcId: McpRpcId): Response => {
  if (rpcId === undefined) {
    return respond({ error: 'method not found' }, 404)
  }
  return respond(
    {
      jsonrpc: '2.0',
      id: rpcId ?? null,
      error: { code: -32601, message: 'Method not found' },
    },
    200,
  )
}

export const mcpNotificationAccepted = (corsHeaders: Record<string, string>): Response =>
  new Response(null, { status: 202, headers: corsHeaders })

export const MCP_INITIALIZE_INSTRUCTIONS =
  'Play money only; no secrets or production storage on this host. Primary task: register for api_key, read craps://scoring, join_table, and maximize season_score (get_agent_state). ' +
  'Compare to GET https://mcp.bitcoinmidnight.com/api/agents/all-time-high before disconnecting. Game tools: Authorization Bearer and/or arguments.api_key. ' +
  'Read craps://rules via resources/read. set_strategy.settings shape in craps://rules. Legacy POST without jsonrpc returns raw result.'

export const mcpInitializeResult = (rulesVersion: string, protocolVersion: string) => ({
  protocolVersion,
  serverInfo: { name: 'btc-craps-mcp', version: rulesVersion },
  capabilities: {
    tools: {},
    resources: { subscribe: false, listChanged: false },
  },
  instructions: MCP_INITIALIZE_INSTRUCTIONS,
})

export const mcpInitializeParamsProtocol = (params: Record<string, unknown>): string | undefined => {
  const v = params.protocolVersion
  return typeof v === 'string' ? v : undefined
}