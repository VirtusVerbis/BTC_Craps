export const EXCHANGE_USER_AGENT = 'BTC-Craps-Agent-MCP/1.0 (+https://bitcoinmidnight.com/agents/)'

export const exchangeJsonHeaders = (extra?: Record<string, string>): HeadersInit => ({
  Accept: 'application/json',
  'User-Agent': EXCHANGE_USER_AGENT,
  ...extra,
})