import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { JSON_RPC_PARSE_ERROR, readRequestJson } from './mcpJsonBody.ts'

describe('readRequestJson', () => {
  it('returns parse failure for malformed JSON', async () => {
    const request = new Request('https://example/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{not json',
    })
    const out = await readRequestJson(request)
    assert.equal(out.ok, false)
    assert.equal(JSON_RPC_PARSE_ERROR.error.code, -32700)
  })

  it('parses valid JSON', async () => {
    const request = new Request('https://example/mcp', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"jsonrpc":"2.0","method":"ping","id":1}',
    })
    const out = await readRequestJson(request)
    assert.equal(out.ok, true)
    if (!out.ok) return
    assert.equal((out.value as { method?: string }).method, 'ping')
  })
})