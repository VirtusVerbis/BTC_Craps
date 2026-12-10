import type { AgentErrorBody } from './errors'

export type McpRequestPayload = {
  jsonrpc?: string
  id?: string | number | null
  method?: string
  params?: Record<string, unknown>
}

export type McpRpcId = string | number | null | undefined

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

export const MCP_INITIALIZE_INSTRUCTIONS =
  'Play money only. Register at POST /api/register, then Bearer auth on POST /mcp. ' +
  'Read craps://rules via resources/read (or GET /mcp/resources for the catalog). ' +
  'Use tools/list inputSchema for set_strategy.settings. JSON-RPC 2.0 optional (jsonrpc + id).'

export const mcpInitializeResult = (rulesVersion: string) => ({
  protocolVersion: '2024-11-05',
  serverInfo: { name: 'btc-craps-mcp', version: rulesVersion },
  capabilities: {
    tools: { listChanged: false },
    resources: { subscribe: false, listChanged: false },
  },
  instructions: MCP_INITIALIZE_INSTRUCTIONS,
})