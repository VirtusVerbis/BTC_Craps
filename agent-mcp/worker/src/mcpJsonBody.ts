export type JsonRpcParseErrorBody = {
  jsonrpc: '2.0'
  id: null
  error: { code: -32700; message: 'Parse error' }
}

export const JSON_RPC_PARSE_ERROR: JsonRpcParseErrorBody = {
  jsonrpc: '2.0',
  id: null,
  error: { code: -32700, message: 'Parse error' },
}

export const readRequestJson = async (request: Request): Promise<{ ok: true; value: unknown } | { ok: false }> => {
  try {
    return { ok: true, value: await request.json() }
  } catch {
    return { ok: false }
  }
}