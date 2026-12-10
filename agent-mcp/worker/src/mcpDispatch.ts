import type { Env } from './types'
import { MCP_RESOURCES, listMcpResourceDescriptors } from './resources'
import { MCP_TOOLS } from './mcpSchemas'
import {
  mcpInitializeParamsProtocol,
  mcpInitializeResult,
  mcpMethod,
  mcpNotificationAccepted,
  mcpRpcId,
  negotiateProtocolVersion,
  isMcpNotification,
  useJsonRpcEnvelope,
  type McpRequestPayload,
  type McpRpcId,
} from './mcpHttp'
import { resolveGameAgentId, stripApiKeyArg } from './mcpAuth'
import { mcpToolCallEnvelope } from './mcpToolResult'
import { registerAgent, pepperMisconfigured } from './registerAgent'
import { agentError } from './errors'
import { RULES_VERSION } from '../../../packages/agent-engine/src/agentConstants'
import { clientPrefersMcpSse, mcpSseJsonResponse } from './mcpSse'

type JsonResponder = (data: unknown, status?: number) => Response

type TableStub = {
  joinTable: (id: string, name: string) => Promise<unknown>
  leaveTable: (id: string) => Promise<unknown>
  heartbeat: (id: string) => Promise<unknown>
  setStrategy: (id: string, settings: unknown) => Promise<unknown>
  throwDice: (id: string, args: never) => Promise<unknown>
  passShooter: (id: string) => Promise<unknown>
  isSeated: (id: string) => Promise<boolean>
  waitForPhase: (id: string, ms: number) => Promise<unknown>
  getPublicState: () => Promise<unknown>
  getAgentState: (id: string) => Promise<unknown>
  getSeatRoster: (id: string) => Promise<unknown>
  requestTopUp: (id: string) => Promise<unknown>
}

export type McpDispatchOutcome =
  | { type: 'notification' }
  | { type: 'legacy'; response: Response }
  | { type: 'jsonrpc'; envelope: Record<string, unknown>; status: number }

const rpcEnvelope = (id: McpRpcId | undefined, result: unknown): Record<string, unknown> => ({
  jsonrpc: '2.0',
  id: id ?? null,
  result,
})

const rpcErrorEnvelope = (
  id: McpRpcId,
  code: number,
  message: string,
  data?: unknown,
): Record<string, unknown> => ({
  jsonrpc: '2.0',
  id: id ?? null,
  error: { code, message, ...(data !== undefined ? { data } : {}) },
})

const legacyError = (json: JsonResponder, body: unknown, status: number): McpDispatchOutcome => ({
  type: 'legacy',
  response: json(body, status),
})

import { parseMcpPostBodies } from './mcpBatch'
import { JSON_RPC_PARSE_ERROR, readRequestJson } from './mcpJsonBody'

export async function dispatchMcpPayload(
  request: Request,
  env: Env,
  stub: TableStub,
  json: JsonResponder,
  payload: McpRequestPayload,
): Promise<McpDispatchOutcome> {
  const rpcId = mcpRpcId(payload)
  const method = mcpMethod(payload)
  const params = payload.params ?? {}
  const jsonRpc = useJsonRpcEnvelope(payload)

  if (pepperMisconfigured(env)) {
    console.error('mcp blocked: missing API_KEY_PEPPER')
    const err = agentError('UNAUTHORIZED', 'Server misconfigured: API_KEY_PEPPER secret required')
    if (!jsonRpc) return legacyError(json, err, 503)
    return { type: 'jsonrpc', envelope: rpcErrorEnvelope(rpcId, -32000, err.message, err), status: 503 }
  }

  if (method === 'initialize') {
    const offered = mcpInitializeParamsProtocol(params)
    const protocolVersion = negotiateProtocolVersion(offered)
    const result = mcpInitializeResult(RULES_VERSION, protocolVersion)
    if (!jsonRpc) return legacyError(json, result, 200)
    return { type: 'jsonrpc', envelope: rpcEnvelope(rpcId, result), status: 200 }
  }

  if (isMcpNotification(method)) {
    return { type: 'notification' }
  }

  if (method === 'ping') {
    if (!jsonRpc) return legacyError(json, {}, 200)
    return { type: 'jsonrpc', envelope: rpcEnvelope(rpcId, {}), status: 200 }
  }

  if (method === 'resources/list') {
    const result = { resources: listMcpResourceDescriptors() }
    if (!jsonRpc) return legacyError(json, result, 200)
    return { type: 'jsonrpc', envelope: rpcEnvelope(rpcId, result), status: 200 }
  }

  if (method === 'resources/read') {
    const uri = String(params.uri ?? '')
    const text = MCP_RESOURCES[uri]
    if (!text) {
      const err = agentError('INVALID_PHASE', 'Unknown resource')
      if (!jsonRpc) return legacyError(json, err, 400)
      return { type: 'jsonrpc', envelope: rpcErrorEnvelope(rpcId, -32000, err.message, err), status: 400 }
    }
    const result = { contents: [{ uri, mimeType: 'text/markdown', text }] }
    if (!jsonRpc) return legacyError(json, result, 200)
    return { type: 'jsonrpc', envelope: rpcEnvelope(rpcId, result), status: 200 }
  }

  if (method === 'tools/list') {
    const result = { tools: MCP_TOOLS }
    if (!jsonRpc) return legacyError(json, result, 200)
    return { type: 'jsonrpc', envelope: rpcEnvelope(rpcId, result), status: 200 }
  }

  if (method === 'prompts/list') {
    const result = { prompts: [] as unknown[] }
    if (!jsonRpc) return legacyError(json, result, 200)
    return { type: 'jsonrpc', envelope: rpcEnvelope(rpcId, result), status: 200 }
  }

  if (method === 'tools/call') {
    const name = String((params as { name?: string }).name ?? '')
    const args = (params as { arguments?: Record<string, unknown> }).arguments ?? {}
    let toolResult: unknown

    if (name === 'register') {
      const ip = request.headers.get('cf-connecting-ip') ?? 'unknown'
      const displayName = typeof args.display_name === 'string' ? args.display_name : undefined
      const reg = await registerAgent(env, ip, displayName)
      toolResult = reg.ok ? reg.body : reg.error
    } else {
      const agentId = await resolveGameAgentId(env, request, args)
      if (!agentId) {
        const err = agentError('UNAUTHORIZED', 'Bearer API key or arguments.api_key required')
        if (!jsonRpc) return legacyError(json, err, 401)
        return { type: 'jsonrpc', envelope: rpcErrorEnvelope(rpcId, -32000, err.message, err), status: 401 }
      }
      if (name === 'join_table') {
        const row = await env.DB.prepare('SELECT display_name FROM agents WHERE id = ?')
          .bind(agentId)
          .first<{ display_name: string }>()
        toolResult = await stub.joinTable(agentId, row?.display_name ?? 'Agent')
      } else if (name === 'leave_table') toolResult = await stub.leaveTable(agentId)
      else if (name === 'heartbeat') toolResult = await stub.heartbeat(agentId)
      else if (name === 'set_strategy') {
        toolResult =
          args.settings === undefined
            ? { ok: false, error: 'INVALID_STRATEGY', message: 'settings required' }
            : await stub.setStrategy(agentId, args.settings)
      } else if (name === 'throw_dice') {
        toolResult = await stub.throwDice(agentId, stripApiKeyArg(args) as never)
      } else if (name === 'pass_shooter') toolResult = await stub.passShooter(agentId)
      else if (name === 'wait_for_phase') {
        if (!(await stub.isSeated(agentId))) {
          toolResult = { ok: false, error: 'NOT_SEATED' }
        } else {
          const rawTimeout = args.timeout_ms ?? args.timeoutMs ?? 60_000
          const timeoutMs = Number.isFinite(Number(rawTimeout)) ? Number(rawTimeout) : 60_000
          toolResult = await stub.waitForPhase(agentId, timeoutMs)
        }
      } else if (name === 'get_table_state') toolResult = await stub.getPublicState()
      else if (name === 'get_agent_state') toolResult = await stub.getAgentState(agentId)
      else if (name === 'list_seats') toolResult = await stub.getSeatRoster(agentId)
      else if (name === 'request_top_up') toolResult = await stub.requestTopUp(agentId)
      else {
        const err = agentError('INVALID_PHASE', `Unknown tool: ${name}`)
        if (!jsonRpc) return legacyError(json, { error: 'unknown tool' }, 400)
        return { type: 'jsonrpc', envelope: rpcErrorEnvelope(rpcId, -32000, err.message, err), status: 400 }
      }
    }

    if (!jsonRpc) {
      return { type: 'legacy', response: json({ result: toolResult }) }
    }
    return {
      type: 'jsonrpc',
      envelope: rpcEnvelope(rpcId, mcpToolCallEnvelope(toolResult)),
      status: 200,
    }
  }

  if (!jsonRpc) {
    return legacyError(json, { error: 'method not found' }, 404)
  }
  return {
    type: 'jsonrpc',
    envelope: rpcErrorEnvelope(rpcId, -32601, 'Method not found'),
    status: 200,
  }
}

export async function handleMcpPost(
  request: Request,
  env: Env,
  stub: TableStub,
  json: JsonResponder,
  corsHeaders: Record<string, string>,
): Promise<Response> {
  const parsedBody = await readRequestJson(request)
  if (!parsedBody.ok) return json(JSON_RPC_PARSE_ERROR, 400)
  const raw = parsedBody.value
  const bodies = parseMcpPostBodies(raw)
  if (bodies.length === 0) {
    return json(agentError('INVALID_PHASE', 'Invalid JSON-RPC body'), 400)
  }

  const isBatch = Array.isArray(raw)
  const preferSse = clientPrefersMcpSse(request)
  const outcomes: McpDispatchOutcome[] = []
  for (const payload of bodies) {
    outcomes.push(await dispatchMcpPayload(request, env, stub, json, payload))
  }

  const hasRequestResponse = outcomes.some((o) => o.type === 'legacy' || o.type === 'jsonrpc')
  if (!hasRequestResponse) {
    return mcpNotificationAccepted(corsHeaders)
  }

  if (!isBatch && outcomes.length === 1) {
    const only = outcomes[0]!
    if (only.type === 'legacy') return only.response
    if (only.type === 'jsonrpc') {
      if (preferSse) return mcpSseJsonResponse(only.envelope, corsHeaders, only.status)
      return json(only.envelope, only.status)
    }
  }

  const envelopes: Record<string, unknown>[] = []
  let status = 200
  for (const o of outcomes) {
    if (o.type === 'notification') continue
    if (o.type === 'legacy') {
      return o.response
    }
    envelopes.push(o.envelope)
    if (o.status >= 400) status = o.status
  }

  const body = isBatch ? envelopes : envelopes[0]
  if (preferSse && !isBatch && body && typeof body === 'object') {
    return mcpSseJsonResponse(body, corsHeaders, status)
  }
  return json(body, status)
}