import { game, trainer, initialWeights } from './game-strategy.js'
import { equity, features, predict } from '../public/game-value.js'
import { emptyProfile } from '../public/opponents.js'
import { seeded } from '../public/model.js'
import { mkdirSync, writeFileSync } from 'node:fs'
import teacher from '../public/value-v2-blind.js'

const dir = 'experiments/bonus-498273'
mkdirSync('experiments', { recursive: true })
mkdirSync(dir)
const original = initialWeights()
function evaluate(scores, left) {
  if (!left) return equity(scores, [], 0)
  const xs = features(scores, scores.map(emptyProfile), left)
  for (const x of xs) {
    x.fill(0, 6, 11)
    x[11] = (12 - left) / 10
  }
  return predict(xs, teacher.weights)
}
const learners = [trainer(true), trainer(true)]
const bonuses = [0, 0]
const stream = (i) => Math.imul(i, 728381) + 498273
const random = seeded(893107)
for (let i = 0; i < 4000; i++) {
  const rows = []
  game(
    stream(i),
    4,
    null,
    (a, b, target, bonus) => rows.push({ a, b, target, bonus, u: random() }),
    null,
    { original, frozen: original, residual: true, evaluate },
  )
  for (const k of [0, 1]) {
    // Both learners get exactly the same number of updates in each game.
    rows.sort((a, b) => k * (b.bonus - a.bonus) || a.u - b.u)
    for (const r of rows.slice(0, 12)) {
      bonuses[k] += Number(r.bonus)
      learners[k].learn(r.a, r.b, r.target)
    }
  }
  if (i % 500 === 499) console.log('training', i + 1, bonuses)
}
writeFileSync(dir + '/weights.json', JSON.stringify(learners.map((l) => [...l.weights])))
let totals = [0, 0, 0],
  changes = [0, 0, 0]
for (let i = 0; i < 8000; i++) {
  const s = stream(4000 + i)
  const wins = [null, ...learners.map((l) => l.weights)].map((w) => Number(game(s, 4, w) === 0))
  const n = i + 1
  wins.forEach((v, j) => (totals[j] += v))
  const comparisons = [
    [1, 0],
    [2, 0],
    [2, 1],
  ].map(([a, b], j) => {
    changes[j] += Number(wins[a] !== wins[b])
    const d = (totals[a] - totals[b]) / n
    return [d, 1.96 * Math.sqrt((changes[j] / n - d * d) / (n - 1))]
  })
  if (n % 500 === 0)
    console.log(JSON.stringify({ n, totals, comparisons, bonuses, samples: learners[0].stats.pairs }))
}
