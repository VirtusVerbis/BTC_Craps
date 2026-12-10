/** Deterministic PRNG from hex seed (manifest). */
export const rngFromSeedHex = (hex: string): (() => number) => {
  let h = 0
  for (let i = 0; i < hex.length; i++) h = (Math.imul(31, h) + hex.charCodeAt(i)) | 0
  return () => {
    h ^= h << 13
    h ^= h >>> 17
    h ^= h << 5
    return ((h >>> 0) % 1_000_000) / 1_000_000
  }
}