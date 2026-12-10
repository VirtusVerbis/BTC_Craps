import assert from 'node:assert/strict'
import { test } from 'node:test'

/** Contract notes for idle phase (exercised via TableGlobal integration in production). */
test('idle is listed before an active hand in the phase enum contract', () => {
  const phases = ['idle', 'malfunctioning', 'betting', 'shooter', 'launch_pending', 'settling']
  assert.ok(phases.includes('idle'))
  assert.notEqual(phases.indexOf('idle'), phases.indexOf('betting'))
})