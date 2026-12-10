const HL_INFO = 'https://api.hyperliquid.xyz/info'

const postHl = async (body: unknown): Promise<{ status: number; text: string }> => {
  const res = await fetch(HL_INFO, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
  return { status: res.status, text: await res.text() }
}

/** One-off production check: Hyperliquid reachable from this Worker isolate? */
export const probeHyperliquid = async (): Promise<Record<string, unknown>> => {
  const now = Date.now()
  const dayAgo = now - 24 * 3_600_000

  const meta = await postHl({ type: 'metaAndAssetCtxs' })
  let btcOi: number | null = null
  let metaOk = false
  if (meta.status === 200) {
    try {
      const body = JSON.parse(meta.text) as [{ universe?: { name: string; isDelisted?: boolean }[] }, unknown[]]
      const idx = body[0]?.universe?.findIndex((u) => u.name === 'BTC' && !u.isDelisted) ?? -1
      if (idx >= 0 && body[1]?.[idx]) {
        const oi = Number((body[1][idx] as { openInterest?: string }).openInterest)
        if (Number.isFinite(oi)) btcOi = oi
      }
      metaOk = true
    } catch {
      metaOk = false
    }
  }

  const trades = await postHl({ type: 'recentTrades', coin: 'BTC' })
  let tradeCount = 0
  let buyBtc = 0
  let sellBtc = 0
  let tradesOk = false
  if (trades.status === 200) {
    try {
      const rows = JSON.parse(trades.text) as { side?: string; sz?: string }[]
      if (Array.isArray(rows)) {
        tradesOk = true
        for (const row of rows) {
          const qty = Number(row.sz)
          if (!(qty > 0)) continue
          tradeCount++
          if (row.side === 'A') sellBtc += qty
          else if (row.side === 'B') buyBtc += qty
        }
      }
    } catch {
      tradesOk = false
    }
  }

  const candles = await postHl({
    type: 'candleSnapshot',
    req: { coin: 'BTC', interval: '1h', startTime: dayAgo, endTime: now },
  })
  let candleHours = 0
  let volume24hBtc = 0
  let candlesOk = false
  if (candles.status === 200) {
    try {
      const rows = JSON.parse(candles.text) as { v?: string }[]
      if (Array.isArray(rows)) {
        candlesOk = true
        candleHours = rows.length
        for (const row of rows) {
          const v = Number(row.v)
          if (Number.isFinite(v)) volume24hBtc += v
        }
      }
    } catch {
      candlesOk = false
    }
  }

  const ok = metaOk && tradesOk && candlesOk && volume24hBtc > 0

  return {
    ok,
    endpoint: HL_INFO,
    meta: { http: meta.status, metaOk, btcOpenInterest: btcOi },
    recentTrades: {
      http: trades.status,
      tradesOk,
      sampleCount: tradeCount,
      buyBtcInSample: buyBtc,
      sellBtcInSample: sellBtc,
    },
    candleSnapshot24h: {
      http: candles.status,
      candlesOk,
      hours: candleHours,
      volumeBtcSum: volume24hBtc,
    },
    substituteNote:
      'Production feed maps candleSnapshot24h volumeBtcSum (50/50) into manifest binanceBuy/binanceSell slots.',
  }
}