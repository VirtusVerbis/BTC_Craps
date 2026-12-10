export const REGISTER_LIMIT_PER_HOUR = 10

const hourBucket = (nowMs: number): number => Math.floor(nowMs / 3_600_000)

export const registerRateLimitKey = (ip: string, nowMs: number): string =>
  `rl:reg:${ip}:${hourBucket(nowMs)}`

/** Returns null if allowed, or ms until the next hour bucket if limited. */
export async function checkRegisterRateLimit(
  kv: KVNamespace,
  ip: string,
  nowMs: number,
): Promise<{ allowed: true } | { allowed: false; retryAfterMs: number }> {
  const key = registerRateLimitKey(ip, nowMs)
  const raw = await kv.get(key)
  const count = raw ? Number.parseInt(raw, 10) : 0
  if (count >= REGISTER_LIMIT_PER_HOUR) {
    const nextBucket = (hourBucket(nowMs) + 1) * 3_600_000
    return { allowed: false, retryAfterMs: Math.max(1_000, nextBucket - nowMs) }
  }
  await kv.put(key, String(count + 1), { expirationTtl: 3_700 })
  return { allowed: true }
}