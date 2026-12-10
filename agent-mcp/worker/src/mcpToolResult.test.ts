import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mcpToolCallEnvelope } from './mcpToolResult.ts'

describe('mcpToolCallEnvelope', () => {
  it('wraps object payload', () => {
    const env = mcpToolCallEnvelope({ ok: true, n: 1 })
    assert.equal(env.content?.[0]?.type, 'text')
    assert.equal((env.structuredContent as { ok: boolean }).ok, true)
  })
})