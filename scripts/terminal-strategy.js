import { game, trainer, initialWeights } from './game-strategy.js'
import { evaluate } from '../public/features.js'
import { writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'

const [train = 12000, test = 20000] = process.argv.slice(2).map(Number)
assert(train > 1 && test > 1)
const dir = 'experiments/terminal-' + train + '-' + test
mkdirSync(dir, { recursive: true })
const seed = (i) => Math.imul(i, 728381) + 721015931
const bank = Object.assign([], { neutral: true, capacity: 63 })
const original = initialWeights()
const score = (x) => evaluate(original, x, new Float64Array(16))
const direct = trainer(true),
  residual = trainer(true)
let different = 0
for (let i = 0; i < train; i++) {
  game(
    seed(i),
    4,
    null,
    (a, b, win, neutral) => {
      direct.learn(a, b, win)
      residual.learn(a, b, score(a) - score(b) + win - neutral)
      different += Number(win !== neutral)
    },
    bank,
  )
  if (i % 500 === 499) console.log('training', i + 1, direct.stats.pairs, different)
}
const models = [null, direct.weights, residual.weights]
assert(models.slice(1).every((w) => w.every(Number.isFinite)))
writeFileSync(dir + '/weights.json', JSON.stringify(models.slice(1).map((w) => [...w])))
const totals = [0, 0, 0],
  changed = [0, 0, 0]
for (let n = 1; n <= test; n++) {
  const wins = models.map((m) => Number(game(seed(train + n), 4, m) === 0))
  wins.forEach((w, i) => (totals[i] += w))
  const paired = [
    [1, 0],
    [2, 0],
    [2, 1],
  ].map(([a, b], j) => {
    changed[j] += Number(wins[a] !== wins[b])
    const delta = (totals[a] - totals[b]) / n
    return { delta, margin: 1.96 * Math.sqrt((changed[j] / n - delta ** 2) / (n - 1)) }
  })
  if (n % 500 === 0 || n === test) {
    const row = JSON.stringify({ train, pairs: direct.stats.pairs, different, n, totals, paired })
    console.log(row)
    writeFileSync(dir + '/results.json', row)
  }
}
