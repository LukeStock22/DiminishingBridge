import { playGame } from './value-games.js'
import { game, trainer, strategicEncoder, initialWeights } from './game-strategy.js'
import { evaluate } from '../public/features.js'
import { seeded, createSearch } from '../public/model.js'
import { observations } from '../public/strategy.js'
import { legal } from '../public/rules.js'
import { equity } from '../public/game-value.js'
import model from '../public/value-v2.js'
import { mkdirSync, writeFileSync } from 'node:fs'

const learners = [trainer(true), trainer(true)]
const original = initialWeights()
const rng = seeded(582073)
const draws = 256
const train = 2000,
  test = 5000
const snapshots = []
for (let i = 0; i < train; i++) {
  // Select a decision from the public view. Actual outcomes and rival cards are discarded.
  const options = []
  playGame(3000000 + 4 * i + 1, null, (v) => {
    if (v.phase === 'play' && v.size <= 8 && v.played.length > 0 && legal(v.hand, v.trick).length > 1)
      options.push(v)
  })
  if (!options.length) continue
  const v = options[Math.floor(rng() * options.length)]
  const cards = legal(v.hand, v.trick)
  const enc = strategicEncoder(
    v.hand,
    v.trick,
    { seat: 0, calls: v.calls, won: v.won, info: observations(4, [...v.played, ...v.trick]) },
    v.scores,
    v.size,
  )
  const xs = cards.map(enc)
  const base = xs.map((x) => evaluate(original, x, new Float64Array(16)))
  const a = base.indexOf(Math.max(...base))
  const seats = v.calls.map(() => null)
  const search = createSearch(v, seats, rng)
  const sums = cards.map(() => 0)
  let mass = 0
  for (let t = 1; t <= draws; t++) {
    search.add(null, false, ({ action, scores, weight }) => {
      const even = scores.map((s, i) => s - v.scores[i])
      const diff =
        equity(scores, v.profiles, v.size - 1, model.weights)[0] -
        equity(even, v.profiles, v.size - 1, model.weights)[0]
      sums[cards.indexOf(action)] += weight * diff
      if (action === cards[a]) mass += weight
    })
    if (t === 1 || t === draws) {
      const labels = []
      for (let b = 0; b < cards.length; b++)
        if (b !== a) labels.push([xs[a], xs[b], base[a] - base[b] + (sums[a] - sums[b]) / mass])
      snapshots.push({ k: Number(t > 1), labels })
    }
  }
  if (i % 200 === 199) console.log('training positions', i + 1)
}
for (let pass = 0; pass < 8; pass++)
  for (const { k, labels } of snapshots) for (const row of labels) learners[k].learn(...row)
mkdirSync('experiments', { recursive: true })
writeFileSync('experiments/hidden-256.json', JSON.stringify(learners.map((l) => [...l.weights])))
let totals = [0, 0, 0],
  changes = [0, 0, 0]
for (let i = 0; i < test; i++) {
  const s = 374931 + Math.imul(i, 829337)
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
    console.log(
      JSON.stringify({
        n,
        totals,
        comparisons,
        positions: snapshots.length / 2,
        pairs: learners[0].stats.pairs / 8,
      }),
    )
}
