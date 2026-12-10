import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { parseMcpPostBodies } from './mcpBatch.ts'

describe('parseMcpPostBodies', () => {
  it('parses batch arrays', () => {
    const bodies = parseMcpPostBodies([
      { jsonrpc: '2.0', id: 1, method: 'initialize' },
      { jsonrpc: '2.0', id: 2, method: 'tools/list' },
    ])
    assert.equal(bodies.length, 2)
    assert.equal(bodies[1]?.method, 'tools/list')
  })
})