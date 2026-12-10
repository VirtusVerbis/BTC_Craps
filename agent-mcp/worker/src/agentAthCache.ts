export const KV_ALL_TIME_HIGH = 'all-time-high'

export const athHoldersFingerprint = (
  holders: readonly { id: string; all_time_high_score: number }[],
): string => holders.map((h) => `${h.id}:${h.all_time_high_score}`).join(',')