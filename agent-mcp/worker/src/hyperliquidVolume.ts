import { exchangeJsonHeaders } from './exchangeFetch'

const HL_INFO = 'https://api.hyperliquid.xyz/info'

const postHl = async (body: unknown): Promise<unknown> => {
  const res = await fetch(HL_INFO, {
    method: 'POST',
    headers: exchangeJsonHeaders({ 'content-type': 'application/json' }),
    body: JSON.stringify(body),
  })
  const text = await res.text()
  if (!res.ok) throw new Error(`hyperliquid HTTP ${res.status}: ${text.slice(0, 120)}`)
  return JSON.parse(text) as unknown
}

/** Rolling ~24h BTC perp volume (sum of 1h candle `v`). Used for agent-table manifest `binance*` slots. */
export const fetchHyperliquid24hVolumeBtc = async (): Promise<number> => {
  const now = Date.now()
  const body = await postHl({
    type: 'candleSnapshot',
    req: { coin: 'BTC', interval: '1h', startTime: now - 24 * 3_600_000, endTime: now },
  })
  if (!Array.isArray(body)) throw new Error('hyperliquid: bad candleSnapshot')
  let sum = 0
  for (const row of body) {
    if (!row || typeof row !== 'object') continue
    const v = Number((row as { v?: string }).v)
    if (Number.isFinite(v)) sum += v
  }
  if (sum <= 0) throw new Error('hyperliquid: no 24h volume')
  return sum
}