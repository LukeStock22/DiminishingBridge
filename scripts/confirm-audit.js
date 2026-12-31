import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { brier, loss } from './observed-net.js'
import { report } from './observed-run.js'
import { corrected } from './confirm-odds.js'
import { merge, plans, shards } from './confirm-run.js'

const root = process.env.CONFIRM_DIR || 'experiments/confirm-v1'
const read = (name) => JSON.parse(readFileSync(root + '/' + name + '.json'))
const states = shards.map(read)
const results = merge(states)
const sums = {}
const models = ['base', 'joint', 'masked']
const bins = Object.fromEntries(models.map((k) => [k, Array(10).fill(0)]))
function record(key, x) {
  assert(Number.isFinite(x))
  const a = (sums[key] ??= [0, 0, 0])
  a[0]++
  a[1] += x
  a[2] += x * x
}
states.forEach(({ done, config }, shard) => {
  assert.deepEqual(config, plans[shards[shard]])
  for (let i = 24; i < done; i++) {
    const row = read('features/' + shard + '/' + i)
    const { me, y, base, xs, joint, masked } = row
    assert.deepEqual(
      [row.shard, row.i, row.trials, row.seed],
      [shard, i, 100000, Math.imul(config[3] + i, 159733) + 735193],
    )
    assert.deepEqual(corrected(xs, base), joint)
    assert.deepEqual(corrected(xs, base, true), masked)
    record('actual', +(me === y))
    for (const k of models) {
      const p = row[k]
      record(k + 'Actor', p[me])
      record(k + 'Bias', p[me] - +(me === y))
      record(k + 'Brier', brier(p, y))
      record(k + 'Loss', loss(p, y))
      p.forEach((q, j) => {
        bins[k][Math.min(9, Math.floor(q * 10))] += (q - +(j === y)) / p.length
      })
    }
    record('maskedDelta', brier(masked, y) - brier(base, y))
    record('maskedVsJoint', brier(masked, y) - brier(joint, y))
  }
})
const matched = report({ sums }).sums
for (const key of ['maskedDelta', 'maskedVsJoint']) {
  assert.equal(matched[key].n, results.all[key].n)
  assert(Math.abs(matched[key].mean - results.all[key].mean) < 1e-12)
}
const ece = Object.fromEntries(
  models.map((k) => [k, bins[k].reduce((a, b) => a + Math.abs(b), 0) / matched.actual.n]),
)
const { jointDelta, maskedLossDelta, maskedActorDelta } = results.all
const { fixedDelta } = results[6]
console.log(
  JSON.stringify(
    {
      trials: 100000,
      completed: states.map((s) => s.done),
      excludedPerShard: 24,
      matched,
      ece,
      jointDelta,
      fixedDelta,
      maskedLossDelta,
      maskedActorDelta,
    },
    null,
    2,
  ),
)
