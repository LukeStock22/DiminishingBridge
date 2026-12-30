import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { run } from '../scripts/observed-run.js'
import { plans, study, mix, roundPolicy } from '../scripts/next-studies.js'

test('five follow-ups resume across training boundaries and freeze weights during test', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'bridge-next-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  for (const [k, [train, , , start]] of Object.entries(plans)) {
    const config = [train ? 12 : 0, 12, 3, start]
    const full = await run(k, join(root, 'full'), config, Infinity, study(k, 4))
    await run(k, root, config, 5, study(k, 4))
    const frozen = await run(k, root, config, config[0] + 3, study(k, 4))
    const resumed = await run(k, root, config, Infinity, study(k, 4))
    assert.deepEqual(resumed.net, frozen.net)
    assert.deepEqual(resumed, full)
    assert.equal(Object.values(resumed.stats.all)[0][0], 12)
    if (k === 'forecasts')
      for (const metric of ['tunedDelta', 'threeDelta', 'jointDelta'])
        assert(full.stats.all[metric][2] > 0)
  }
})
test('mixture updates favor the more accurate source and preserve total probability', () => {
  const state = {}
  const score = (y, rate) =>
    mix(
      state,
      'x',
      [1],
      [
        [0.1, 0.9],
        [0.8, 0.2],
      ],
      y,
      rate,
    )
  const start = score(0, 0.1)
  const end = score(1, 0)
  assert(end[0] > start[0])
  assert(Math.abs(end[0] + end[1] - 1) < 1e-12)
  assert.deepEqual(end, score(0, 0))
})
test('no behavior change without evidence, including legal overtakes', () => {
  const policy = roundPolicy([], 3, 123, { flex: 0, overrides: 0 })
  const pile = [{ seat: 0, card: 5 }]
  for (let i = 0; i < 100; i++)
    assert.equal(policy([2, 8], pile, { seat: 1, calls: [0, 1, 2], won: [0, 1, 0] }), undefined)
})

import { review } from '../scripts/next-review.js'
test('six-seat replication requires a complete report and both safeguards', () => {
  const metrics = () =>
    Object.fromEntries(
      ['fixedDelta', 'fixedLossDelta', 'fixedActorDelta'].map((key) => [
        key,
        { mean: -0.002, margin95: 0.001, n: 2400 },
      ]),
    )
  const report = { task: 'six', config: plans.six, results: { all: metrics(), 6: metrics() } }
  assert(review(report)[0].passed)
  report.results.all.fixedActorDelta.mean = 0.001
  assert(!review(report)[0].passed)
  report.results.all.fixedDelta.n--
  assert.throws(() => review(report))
})
