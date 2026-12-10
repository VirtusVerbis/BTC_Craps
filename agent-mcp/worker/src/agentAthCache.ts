export const KV_ALL_TIME_HIGH = 'all-time-high'

export const invalidateAllTimeHighCache = async (kv: KVNamespace): Promise<void> => {
  await kv.delete(KV_ALL_TIME_HIGH)
}

export const athHoldersFingerprint = (
  holders: readonly { id: string; all_time_high_score: number }[],
): string => holders.map((h) => `${h.id}:${h.all_time_high_score}`).join(',')