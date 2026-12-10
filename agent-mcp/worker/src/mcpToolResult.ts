/** MCP spec tools/call result: content required for JSON-RPC clients. */
export const mcpToolCallEnvelope = (payload: unknown): Record<string, unknown> => {
  const text = typeof payload === 'string' ? payload : JSON.stringify(payload)
  const structured =
    payload !== null && typeof payload === 'object' && !Array.isArray(payload)
      ? (payload as Record<string, unknown>)
      : { value: payload }
  return {
    content: [{ type: 'text', text }],
    structuredContent: structured,
  }
}