import { Game } from '../game.js'
import { bidWeight, botMove, sampler, seeded } from '../public/model.js'
import { playEvidence, style } from '../public/opponents.js'
import { replayEvidence, adaptiveEvidence } from '../public/replay-evidence.js'
import { deal, deck, suit } from '../public/rules.js'
import { learnedCall } from '../public/bidding.js'
import { observations } from '../public/strategy.js'
import { neuralPlay } from '../public/card-policy.js'
import playModel from '../public/play-weights.js'

const positions = Number(process.argv[2] ?? 400)
const draws = Number(process.argv[3] ?? 256)
const seed = Number(process.argv[4] ?? 47492013)
const adaptive = process.argv.includes('--adaptive')
const soften = process.argv.includes('--soften')
const random = seeded(seed)
const tables = ['formula', 'neural', 'mixed', 'random']
const results = []

// One independent decision per deal. Generate ground truth before asking the
// two estimators to score identical public snapshots and proposed layouts.
function position(table) {
  const n = 3 + Math.floor(random() * 4)
  const game = new Game(n, random)
  game.size = 3 + Math.floor(random() * (game.rounds - 2))
  game.hands = deal(n, game.size, random)
  const pool = ['Medium', 'Easy', 'Bold', 'Cautious', 'Random', 'Neural']
  const levels = game.active.map(() => {
    if (table === 'mixed') return pool[Math.floor(random() * pool.length)]
    return { formula: 'Medium', random: 'Random', neural: 'Neural' }[table]
  })
  for (const i of game.active) {
    const v = game.view(i)
    game.call(i, levels[i] === 'Neural' ? learnedCall(v.hand, n) : botMove(v, levels, random))
  }
  const steps = n + Math.floor(random() * n * (game.size - 2))
  for (let j = 0; j < steps; j++) {
    const i = game.turn
    const v = game.view(i)
    const ctx = { seat: i, calls: v.calls, won: v.won, info: observations(n, [...v.played, ...v.trick]) }
    const card =
      levels[i] === 'Neural' ? neuralPlay(v.hand, v.trick, ctx, playModel) : botMove(v, levels, random)
    game.play(i, card)
    if (game.phase === 'trick') game.collect()
  }
  return { view: game.view(game.turn), truth: game.hands }
}

function estimates(view, rng) {
  const levels = view.calls.map(() => null)
  const styles = view.profiles.map(style)
  const sample = sampler(view)
  const playedBy = levels.map(() => [])
  for (const { card, seat } of [...view.played, ...view.trick]) playedBy[seat].push(card)
  const candidates = [playEvidence, adaptive ? adaptiveEvidence : replayEvidence].map((method) => ({
    weight: method(view, levels, styles),
    mass: deck.map(() => new Float64Array(levels.length + 1)),
    sum: 0,
    squared: 0,
  }))
  for (let i = 0; i < draws; i++) {
    const hands = sample(rng)
    const bid = bidWeight(hands, playedBy, view.calls, levels, view.me, styles)
    const owners = deck.map(() => levels.length)
    hands.forEach((h, j) => {
      for (const c of h) owners[c] = j
    })
    const replay = candidates[1].weight(hands)
    for (const [index, candidate] of candidates.entries()) {
      const w = bid * (index ? (soften ? replay ** 0.625 : replay) : candidate.weight(hands))
      candidate.sum += w
      candidate.squared += w * w
      for (const c of deck) candidate.mass[c][owners[c]] += w
    }
  }
  return candidates
}

function score(view, truth, { mass, sum, squared }) {
  const seen = new Set([...view.hand, ...[...view.played, ...view.trick].map((p) => p.card)])
  const errors = []
  const trumps = []
  for (const card of deck) {
    if (seen.has(card)) continue
    const seat = truth.findIndex((h) => h.includes(card))
    const actual = seat < 0 ? truth.length : seat
    const loss = mass[card].reduce((s, v, i) => s + (v / sum - Number(i === actual)) ** 2, 0)
    errors.push(loss)
    if (suit(card) === 3) trumps.push(loss)
  }
  return { brier: mean(errors), spades: trumps.length ? mean(trumps) : null, ess: sum ** 2 / squared }
}

function mean(xs) {
  return xs.reduce((a, b) => a + b, 0) / xs.length
}

for (let i = 0; i < positions; i++) {
  const table = tables[i % tables.length]
  const { view, truth } = position(table)
  const scores = estimates(view, seeded(seed ^ (i + 1))).map((c) => score(view, truth, c))
  results.push({ table, scores })
}

console.log(JSON.stringify({ positions, draws, seed, soften, adaptive }))
for (const table of ['all', ...tables]) {
  const rows = results.filter((r) => table === 'all' || r.table === table)
  const result = { table }
  for (const key of ['brier', 'spades', 'ess']) {
    const pairs = rows.map((r) => r.scores.map((s) => s[key])).filter(([v]) => v !== null)
    if (pairs.length < 2) continue
    const delta = pairs.map(([a, b]) => b - a)
    const diff = mean(delta)
    const margin = 1.96 * Math.sqrt(mean(delta.map((d) => (d - diff) ** 2)) / (pairs.length - 1))
    result[key] = {
      n: pairs.length,
      live: mean(pairs.map(([a]) => a)),
      replay: mean(pairs.map(([, b]) => b)),
      diff,
      margin,
    }
  }
  console.log(
    JSON.stringify(result, (_, value) => (typeof value === 'number' ? +value.toFixed(6) : value)),
  )
}
