import { describe, expect, it } from 'vitest'
import { createThrowState, stageMetrics } from './dicePhysics'
import { telemetryFromSettledState } from './throwTelemetry'

describe('throw telemetry rest position', () => {
  it('reports x and z percent separately for each die', () => {
    const metrics = stageMetrics()
    const state = createThrowState(0, 100, () => 0.5)
    state.phase = 'result'
    state.result = { noRoll: true }
    state.requireWallContact = true
    state.dice[0].alive = true
    state.dice[0].hitBackWall = false
    state.dice[0].x = metrics.width * 0.25
    state.dice[0].z = metrics.wallZ * 0.4
    state.dice[1].alive = true
    state.dice[1].hitBackWall = true
    state.dice[1].x = metrics.width * 0.8
    state.dice[1].z = metrics.wallZ * 0.9

    const telemetry = telemetryFromSettledState(state, 12)
    expect(telemetry.outcome).toBe('no_roll')
    expect(telemetry.no_roll_reason).toBe('missed_wall')
    expect(telemetry.die1_x_pct).toBe(25)
    expect(telemetry.die1_z_pct).toBe(40)
    expect(telemetry.die2_x_pct).toBe(80)
    expect(telemetry.die2_z_pct).toBe(90)
  })
})
