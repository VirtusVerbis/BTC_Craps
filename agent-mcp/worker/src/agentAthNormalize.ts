/** Matches STARTER_BANK in packages/agent-engine (50M black × 10). */
const STARTER_BANK = 500_000_000

/**
 * Legacy ATH values at or above STARTER_BANK were stored as equity/purse peaks.
 * Reconcile stored ATH with the current season-score basis used in agentStats.
 */
export const normalizeStoredAth = (
  storedAth: number,
  purse: number,
  seasonTopUpTotal: number,
): number => {
  const seasonNow = purse - seasonTopUpTotal - STARTER_BANK
  const legacyAsSeason = storedAth >= STARTER_BANK ? storedAth - STARTER_BANK : storedAth
  return Math.max(0, legacyAsSeason, seasonNow)
}