import { game, trainer } from './game-strategy.js'
import { features, predict, equity } from '../public/game-value.js'
import { emptyProfile } from '../public/opponents.js'
import { mkdirSync, writeFileSync } from 'node:fs'
import teacher from '../public/value-v2-blind.js'
import assert from 'node:assert/strict'

// Use only standings for all-learned self-play. The opponent mix never changes.
function evaluate(scores, left) {
  if (!left) return equity(scores, [], 0)
  const xs = features(scores, scores.map(emptyProfile), left)
  for (const x of xs) {
    x.fill(0, 6, 11)
    x[11] = (Math.floor(52 / scores.length) - left - 1) / 10
  }
  return predict(xs, teacher.weights)
}

const [train = 3000, holdout = 5000, generations = 3, seed = 7438293] = process.argv.slice(2).map(Number)
assert(
  teacher.blind &&
    [train, holdout, generations, seed].every((n) => Number.isSafeInteger(n) && n > 0) &&
    holdout > 1,
)
const residual = process.argv.includes('--residual')
const dir =
  'experiments/strategic-value-' +
  [train, holdout, generations, seed].join('-') +
  (residual ? '-residual' : '')
mkdirSync('experiments', { recursive: true })
mkdirSync(dir)
const { learn, weights, stats } = trainer(true)
const original = weights.slice()
const stream = (i) => Math.imul(728381, i) + seed
const baseline = []
for (let g = 1; g <= generations; g++) {
  const frozen = weights.slice()
  for (let i = 0; i < train; i++) {
    game(stream((g - 1) * train + i), 4, null, learn, null, { frozen, evaluate, residual, original })
    if ((i + 1) % 500 === 0) console.log('generation', g, 'games', i + 1)
  }
  assert(weights.every(Number.isFinite))
  writeFileSync(
    dir + '/g' + g + '.json',
    JSON.stringify({ g, train, holdout, seed, ...stats, weights: [...weights] }),
  )
  let base = 0,
    candidate = 0,
    changed = 0
  for (let i = 0; i < holdout; i++) {
    const s = stream(generations * train + i)
    const a = (baseline[i] ??= Number(game(s, 4) === 0))
    const b = Number(game(s, 4, weights) === 0)
    base += a
    candidate += b
    changed += Number(a !== b)
  }
  const diff = (candidate - base) / holdout
  const result = {
    g,
    pairs: stats.pairs,
    base,
    candidate,
    changed,
    diff,
    margin: 1.96 * Math.sqrt((changed / holdout - diff ** 2) / (holdout - 1)),
  }
  console.log(JSON.stringify(result))
  writeFileSync(dir + '/report-' + g + '.json', JSON.stringify(result))
}
