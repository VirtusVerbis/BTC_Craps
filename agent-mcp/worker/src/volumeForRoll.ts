import type { VolumeSnapshot } from '../../../packages/agent-engine/src/manifest'

const PLACEHOLDER_VOLUME = (now: number): VolumeSnapshot => ({
  binanceBuy: 1,
  binanceSell: 1,
  coinbaseBuy: 1,
  coinbaseSell: 1,
  sampledAtMs: now,
})

const volumeSum = (v: VolumeSnapshot): number =>
  v.binanceBuy + v.binanceSell + v.coinbaseBuy + v.coinbaseSell

/** Use feed snapshot only when the delta window has non-zero legs. */
export const volumeForRoll = (lastVolume: VolumeSnapshot | null, nowMs: number): VolumeSnapshot => {
  if (lastVolume && volumeSum(lastVolume) > 0) return lastVolume
  return PLACEHOLDER_VOLUME(nowMs)
}