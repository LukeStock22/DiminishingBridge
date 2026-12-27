// One preselected seat-zero decision per fresh game. Replay only its actual
// action so wider validation is affordable. Compare with the recorded outcome.
import { playGame } from './value-games.js'
import { withForecast } from '../public/forecast.js'
import { createSearch, seeded, futureScores } from '../public/model.js'
import { specialist } from './rollout-study.js'
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
const dir = 'experiments/continuation-check/'
mkdirSync(dir, { recursive: true })
const n = 4800,
  budget = 384
const models = Array.from({ length: 4 }, (_, i) => [undefined, specialist(i + 3, 5), specialist(i + 3)])
function evaluate(i) {
  const seats = 3 + (i % 4),
    size = 4 + (Math.floor(i / 4) % 5),
    bid = !!(Math.floor(i / 20) % 2),
    balanced = !!(Math.floor(i / 40) % 2)
  const id = 33100000 + i
  let v, a, earned
  const winner = playGame(
    id,
    (scores, _, left) => {
      if (left === size - 1) earned = scores[0] - v.scores[0]
    },
    (view, action) => {
      if (view.size === size && view.played.length === 0 && (view.phase === 'call') === bid) {
        v = view
        a = action
      }
    },
    balanced,
    undefined,
    seats,
  )
  const hit = Number(earned === (bid ? a : v.calls[0]) + 10)
  assert(Number.isInteger(earned))
  const levels = v.calls.map(() => null)
  const searches = models[seats - 3]
    .slice(0, size < 6 ? 2 : 3)
    .map((fn) =>
      withForecast(
        v,
        levels,
        createSearch(v, levels, seeded(537782 + Math.imul(i, 887)), a, undefined, undefined, fn),
      ),
    )
  for (const search of searches) if (search.warmup) for (let k = 0; k < budget; k++) search.warmup()
  const random = seeded(187451 + Math.imul(i, 6467))
  for (let k = 0; k < budget; k++) {
    const future = futureScores(size, levels, random)
    for (const search of searches) search.add(future)
  }
  const metrics = searches.map((s) => {
    const { rows } = s.results()
    assert.equal(rows.length, 1)
    const r = rows[0]
    const eq = r.forecast.equity
    return {
      exact: (hit - r.exact) ** 2,
      actor: (Number(winner === 0) - r.forecast.win) ** 2,
      brier: eq.reduce((sum, p, j) => sum + (Number(winner === j) - p) ** 2, 0),
      loss: -Math.log(Math.max(eq[winner], 1e-6)),
      points: (earned - r.score) ** 2,
    }
  })
  if (metrics.length === 2) metrics.push(metrics[1])
  return { i, seats, size, bid, balanced, metrics }
}
const arg = process.argv[2]
if (arg === 'report') {
  const rows = Array.from({ length: n }, (_, i) => {
    const r = JSON.parse(readFileSync(dir + i + '.json'))
    assert.equal(r.i, i)
    return r
  })
  const groups = {
    all: rows,
    bid: rows.filter((r) => r.bid),
    play: rows.filter((r) => !r.bid),
    long: rows.filter((r) => r.size >= 6),
    balanced: rows.filter((r) => r.balanced),
    mixed: rows.filter((r) => !r.balanced),
  }
  const result = { budget, groups: {} }
  for (const [name, g] of Object.entries(groups)) {
    const stats = { n: g.length }
    for (const k of Object.keys(rows[0].metrics[0])) {
      const means = [0, 1, 2].map((i) => g.reduce((s, r) => s + r.metrics[i][k], 0) / g.length)
      const margins = [1, 2].map(
        (i) =>
          1.96 *
          Math.sqrt(
            g.reduce((s, r) => s + (r.metrics[i][k] - r.metrics[0][k] - means[i] + means[0]) ** 2, 0) /
              (g.length * (g.length - 1)),
          ),
      )
      stats[k] = { means, margins }
    }
    result.groups[name] = stats
  }
  writeFileSync('research/continuation-check.json', JSON.stringify(result, null, 2) + '\n')
} else {
  const shard = Number(arg)
  assert([0, 1, 2, 3].includes(shard))
  for (let j = shard; j < n; j += 4) {
    const i = j - shard + ((shard + Math.floor(j / 4)) % 4)
    const f = dir + i + '.json'
    if (existsSync(f)) continue
    writeFileSync(f + '.tmp', JSON.stringify(evaluate(i)))
    renameSync(f + '.tmp', f)
  }
}
