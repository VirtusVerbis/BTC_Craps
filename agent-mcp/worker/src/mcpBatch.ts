import type { McpRequestPayload } from './mcpHttp'

export const parseMcpPostBodies = (raw: unknown): McpRequestPayload[] => {
  if (Array.isArray(raw)) {
    return raw.filter((item): item is McpRequestPayload => !!item && typeof item === 'object' && !Array.isArray(item))
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return [raw as McpRequestPayload]
  }
  return []
}