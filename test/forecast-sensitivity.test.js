import test from 'node:test'
import assert from 'node:assert/strict'
import { sensitivity } from '../scripts/forecast-sensitivity.js'

test('resampling identical forecasts preserves pairing across both seats and models', () => {
  const rows = Array.from({ length: 32 }, (_, i) => {
    const p = i / 32
    return { live: [p, 1 - p], refit: [p, 1 - p], winningSeat: i % 2 }
  })
  const result = sensitivity(rows, 100)
  assert.equal(result.delta, 0)
  assert.deepEqual(result.ecePP[1].range, [0, 0])
  assert.throws(() => sensitivity(rows.slice(1)))
})

test('the actor score uses seat zero and calibration gaps are percentage points', () => {
  const result = sensitivity(Array(16).fill({ live: [1, 0, 0], refit: [0, 1, 0], winningSeat: 1 }), 100)
  assert.deepEqual(result.actorBrier, [1, 0])
  assert.equal(result.delta, -1)
  for (const { gap } of result.ecePP) {
    assert.ok(Math.abs(gap[0] - 200 / 3) < 1e-8)
    assert.equal(gap[1], 0)
  }
})
