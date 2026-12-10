import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_PROTOCOL_VERSION,
  isHandshakeMethod,
  isMcpNotification,
  negotiateProtocolVersion,
} from './mcpHttp.ts'

describe('negotiateProtocolVersion', () => {
  it('defaults when client sends nothing', () => {
    assert.equal(negotiateProtocolVersion(undefined), DEFAULT_PROTOCOL_VERSION)
    assert.equal(negotiateProtocolVersion(''), DEFAULT_PROTOCOL_VERSION)
  })

  it('accepts supported offers', () => {
    assert.equal(negotiateProtocolVersion('2025-03-26'), '2025-03-26')
    assert.equal(negotiateProtocolVersion('2024-11-05'), '2024-11-05')
  })

  it('returns newest supported for unknown newer client', () => {
    assert.equal(negotiateProtocolVersion('2099-01-01'), '2025-03-26')
  })
})

describe('isMcpNotification', () => {
  it('matches notifications namespace', () => {
    assert.equal(isMcpNotification('notifications/initialized'), true)
    assert.equal(isMcpNotification('initialize'), false)
  })
})

describe('isHandshakeMethod', () => {
  it('includes discovery methods without auth', () => {
    assert.equal(isHandshakeMethod('initialize'), true)
    assert.equal(isHandshakeMethod('ping'), true)
    assert.equal(isHandshakeMethod('tools/list'), true)
    assert.equal(isHandshakeMethod('notifications/initialized'), true)
    assert.equal(isHandshakeMethod('tools/call'), false)
  })
})