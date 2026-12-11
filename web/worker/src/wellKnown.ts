/** Ownership / registry proofs — served by the worker before assets (and PoW gates). */

export const glamaConnectorClaim = {
  $schema: 'https://glama.ai/mcp/schemas/connector.json',
  claim: 'glama_claim_zdslBaHVqhrfaniVicxsjiG86tt5mhZ0',
} as const

const MCP_REGISTRY_AUTH_PROOF =
  'v=MCPv1; k=ed25519; p=x7LTq9kZAkVKNna37jxqsvoZZAekmjB4/sVrjjpuhyk='

const MCPTRY_VERIFY =
  'mcptry-verify=TVu-AyXOqQ0rnH16uzJfpoOFN5OndrDr'

const wellKnownHandlers: Record<
  string,
  { contentType: string; body: string }
> = {
  '/.well-known/glama.json': {
    contentType: 'application/json; charset=utf-8',
    body: JSON.stringify(glamaConnectorClaim),
  },
  '/.well-known/mcp-registry-auth': {
    contentType: 'text/plain; charset=utf-8',
    body: MCP_REGISTRY_AUTH_PROOF,
  },
  '/.well-known/mcptry-verify.txt': {
    contentType: 'text/plain; charset=utf-8',
    body: MCPTRY_VERIFY,
  },
}

export function wellKnownResponse(pathname: string, method: string): Response | null {
  const entry = wellKnownHandlers[pathname]
  if (!entry) return null
  if (method !== 'GET' && method !== 'HEAD') return null
  const headers = {
    'content-type': entry.contentType,
    'cache-control': 'public, max-age=60',
  }
  if (method === 'HEAD') {
    return new Response(null, { status: 200, headers })
  }
  return new Response(entry.body, { status: 200, headers })
}