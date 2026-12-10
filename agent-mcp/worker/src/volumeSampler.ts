import type { VolumeSnapshot } from '../../../packages/agent-engine/src/manifest'
import { DIE_VOLUME_WINDOW_MS } from '../../../packages/agent-engine/src/agentConstants'
import { exchangeJsonHeaders } from './exchangeFetch'
import { fetchHyperliquid24hVolumeBtc } from './hyperliquidVolume'

export interface VolumeTotals {
  binanceBuy: number
  binanceSell: number
  coinbaseBuy: number
  coinbaseSell: number
}

interface Sample extends VolumeTotals {
  t: number
}

const empty = (): VolumeTotals => ({
  binanceBuy: 0,
  binanceSell: 0,
  coinbaseBuy: 0,
  coinbaseSell: 0,
})

/** Mirrors browser useDiceVolumeWindow delta window. */
export class VolumeSampler {
  private prev: VolumeTotals | null = null
  private samples: Sample[] = []
  private lastSampleAt = 0

  ingest(totals: VolumeTotals, nowMs: number): void {
    const prior = this.prev
    this.prev = { ...totals }
    if (!prior) {
      this.lastSampleAt = nowMs
      return
    }
    const delta = (next: number, old: number) => (next >= old ? next - old : next)
    this.samples.push({
      t: nowMs,
      binanceBuy: delta(totals.binanceBuy, prior.binanceBuy),
      binanceSell: delta(totals.binanceSell, prior.binanceSell),
      coinbaseBuy: delta(totals.coinbaseBuy, prior.coinbaseBuy),
      coinbaseSell: delta(totals.coinbaseSell, prior.coinbaseSell),
    })
    const cutoff = nowMs - DIE_VOLUME_WINDOW_MS
    this.samples = this.samples.filter((s) => s.t >= cutoff)
    this.lastSampleAt = nowMs
  }

  windowTotals(): VolumeTotals {
    return this.samples.reduce(
      (acc, s) => ({
        binanceBuy: acc.binanceBuy + s.binanceBuy,
        binanceSell: acc.binanceSell + s.binanceSell,
        coinbaseBuy: acc.coinbaseBuy + s.coinbaseBuy,
        coinbaseSell: acc.coinbaseSell + s.coinbaseSell,
      }),
      empty(),
    )
  }

  snapshot(nowMs: number): VolumeSnapshot {
    const w = this.windowTotals()
    return {
      ...w,
      sampledAtMs: nowMs,
    }
  }

  isStale(nowMs: number, staleMs: number): boolean {
    return this.lastSampleAt === 0 || nowMs - this.lastSampleAt > staleMs
  }

  /**
   * First ingest only stores a baseline; the 3s delta window is empty until a second poll.
   * Seed a tiny synthetic sample so early rolls do not get all-zero volume on manifests.
   */
  ensureWarmWindow(totals: VolumeTotals, nowMs: number): void {
    const w = this.windowTotals()
    if (w.binanceBuy + w.binanceSell + w.coinbaseBuy + w.coinbaseSell > 0) return
    const base = Math.max(
      totals.binanceBuy + totals.binanceSell + totals.coinbaseBuy + totals.coinbaseSell,
      1,
    )
    const leg = base * 1e-6
    this.samples.push({
      t: nowMs,
      binanceBuy: leg * 0.25,
      binanceSell: leg * 0.25,
      coinbaseBuy: leg * 0.25,
      coinbaseSell: leg * 0.25,
    })
    this.lastSampleAt = nowMs
  }
}

const readExchangeJson = async (
  label: string,
  url: string,
): Promise<{ volume: string }> => {
  const res = await fetch(url, { headers: exchangeJsonHeaders() })
  const text = await res.text()
  if (!res.ok) throw new Error(`${label} HTTP ${res.status}: ${text.slice(0, 120)}`)
  try {
    return JSON.parse(text) as { volume: string }
  } catch {
    throw new Error(`${label} non-JSON (${res.status}): ${text.slice(0, 120)}`)
  }
}

/**
 * MCP worker volume poll. Manifest keys `binanceBuy`/`binanceSell` are filled from Hyperliquid
 * BTC perp (not Binance). Coinbase REST fills `coinbase*`. Split 50/50 per leg (ticker has no side).
 */
export const fetchExchangeTotals = async (): Promise<VolumeTotals> => {
  const coinbase = await readExchangeJson(
    'coinbase',
    'https://api.exchange.coinbase.com/products/BTC-USD/stats',
  )
  const c = Number.parseFloat(coinbase.volume) || 0

  let hl = 0
  try {
    hl = await fetchHyperliquid24hVolumeBtc()
  } catch {
    hl = 0
  }

  if (hl <= 0 && c <= 0) throw new Error('exchange volume unavailable')

  return {
    binanceBuy: hl * 0.5,
    binanceSell: hl * 0.5,
    coinbaseBuy: c * 0.5,
    coinbaseSell: c * 0.5,
  }
}