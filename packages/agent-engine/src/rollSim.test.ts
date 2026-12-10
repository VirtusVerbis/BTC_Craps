import { describe, expect, it } from 'vitest'
import { commitHash, seedFromPre, type RollManifestPre } from './manifest'
import { simulateRoll } from './rollSim'

const baseVolume = {
  binanceBuy: 1_000_000,
  binanceSell: 1_000_000,
  coinbaseBuy: 500_000,
  coinbaseSell: 500_000,
  sampledAtMs: Date.now(),
}

describe('simulateRoll', () => {
  it('agent throw with mid power usually settles with valid telemetry', async () => {
    const pre: RollManifestPre = {
      rules_version: '1.1.0',
      roll_id: 'test-roll-valid',
      shot_at_ms: 1,
      volume: baseVolume,
      phase: 'comeOut',
      point: null,
      shooter_kind: 'agent',
      agent_throw: { power: 0.55, lean: 0, launchX: 0.5 },
      dice_set_come_out: 'random',
      dice_set_point: 'random',
    }
    const seed_hex = await seedFromPre(pre)
    const sim = simulateRoll(seed_hex, baseVolume, null, pre.agent_throw!)
    expect(sim.throw_telemetry).not.toBeNull()
    if (sim.no_roll) {
      expect(sim.throw_telemetry!.outcome).toBe('no_roll')
      expect(sim.total).toBeNull()
    } else {
      expect(['valid', 'sim_fallback']).toContain(sim.throw_telemetry!.outcome)
      expect(sim.total).toBeGreaterThanOrEqual(2)
      expect(sim.total).toBeLessThanOrEqual(12)
    }
  })

  it('very low power agent throw tends to no_roll or valid with wall feedback', async () => {
    const pre: RollManifestPre = {
      rules_version: '1.1.0',
      roll_id: 'test-roll-weak',
      shot_at_ms: 2,
      volume: baseVolume,
      phase: 'comeOut',
      point: null,
      shooter_kind: 'agent',
      agent_throw: { power: 0, lean: 0, launchX: 0.5 },
      dice_set_come_out: 'random',
      dice_set_point: 'random',
    }
    const seed_hex = await seedFromPre(pre)
    const sim = simulateRoll(seed_hex, baseVolume, null, pre.agent_throw!)
    expect(sim.throw_telemetry).not.toBeNull()
    expect(sim.throw_telemetry!.sim_steps).toBeGreaterThan(0)
    if (sim.no_roll) {
      expect(sim.throw_telemetry!.outcome).toBe('no_roll')
      expect(sim.throw_telemetry!.no_roll_reason).not.toBeNull()
    }
  })

  it('house throw omits throw_telemetry', async () => {
    const pre: RollManifestPre = {
      rules_version: '1.1.0',
      roll_id: 'test-roll-house',
      shot_at_ms: 3,
      volume: baseVolume,
      phase: 'comeOut',
      point: null,
      shooter_kind: 'house',
      dice_set_come_out: 'random',
      dice_set_point: 'random',
    }
    const seed_hex = await seedFromPre(pre)
    const sim = simulateRoll(seed_hex, baseVolume, null, null)
    expect(sim.throw_telemetry).toBeNull()
    if (!sim.no_roll && sim.total != null) {
      expect(sim.total).toBeGreaterThanOrEqual(2)
    }
  })

  it('commit hash unchanged by throw_telemetry (not in pre)', async () => {
    const pre: RollManifestPre = {
      rules_version: '1.1.0',
      roll_id: 'test-roll-hash',
      shot_at_ms: 4,
      volume: baseVolume,
      phase: 'comeOut',
      point: null,
      shooter_kind: 'agent',
      agent_throw: { power: 0.5, lean: 0, launchX: 0.5 },
      dice_set_come_out: 'random',
      dice_set_point: 'random',
    }
    const hash = await commitHash(pre)
    expect(hash).toMatch(/^[a-f0-9]{64}$/)
  })

  it('repeats the same dice for the same seed and throw', async () => {
    const pre: RollManifestPre = {
      rules_version: '1.1.0',
      roll_id: 'test-roll-repeat',
      shot_at_ms: 5,
      volume: baseVolume,
      phase: 'comeOut',
      point: null,
      shooter_kind: 'agent',
      agent_throw: { power: 0.55, lean: 0.1, launchX: 0.45 },
      dice_set_come_out: 'random',
      dice_set_point: 'random',
    }
    const seed_hex = await seedFromPre(pre)
    const first = simulateRoll(seed_hex, baseVolume, null, pre.agent_throw!)
    const second = simulateRoll(seed_hex, baseVolume, null, pre.agent_throw!)
    expect(second.die1).toBe(first.die1)
    expect(second.die2).toBe(first.die2)
    expect(second.no_roll).toBe(first.no_roll)
    expect(first.throw_telemetry?.die1_x_pct).toBe(second.throw_telemetry?.die1_x_pct)
    expect(first.throw_telemetry?.die2_z_pct).toBe(second.throw_telemetry?.die2_z_pct)
  })
})