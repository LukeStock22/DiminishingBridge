import { learnedCall } from '../public/bidding.js'
import { neuralPlay } from '../public/card-policy.js'
import model from '../public/play-weights.js'
import { observations } from '../public/strategy.js'
// One prespecified forecast per independent game. Never reuse simulation draws
// for actual play. The true outcome includes any one-card playoffs.
import { Game } from '../game.js'
import { botMove, createSearch, futureScores, seeded } from '../public/model.js'
import assert from 'node:assert/strict'

const games = Number(process.argv[2] ?? 4000)
const trials = Number(process.argv[3] ?? 128)
const hard = process.argv.includes('--hard')
const confirm = process.argv.includes('--confirm')
const mixed = process.argv.includes('--mixed')
assert(Number.isSafeInteger(games) && games >= 10 && Number.isSafeInteger(trials) && trials >= 16)
const rows = []
for (let i = 0; i < games; i++) {
  const actual = seeded((confirm ? 9173514 : mixed ? 471272 : 653951) + Math.imul(i, 170167)),
    simulation = seeded((confirm ? 4492123 : mixed ? 571289 : 3250112) + Math.imul(i, 532033))
  const count = 3 + (i % 4)
  const game = new Game(count, actual)
  const roster = game.active.map((j) => (j === 1 && hard ? 'Hard' : j % 3 === 2 ? 'Easy' : 'Medium'))
  const size = 1 + Math.floor(actual() * game.rounds)
  const atCall = !!(i & 4)
  const target = atCall ? 0 : Math.floor(actual() * size)
  const proxy = mixed || !!(i & 8)
  const strong = mixed && !!(i & 8)
  let row
  while (game.phase !== 'over') {
    if (game.phase === 'trick') {
      game.collect()
      continue
    }
    if (game.phase === 'round') {
      game.nextRound()
      continue
    }
    const calling = game.phase === 'call'
    const seat = calling ? game.calls.indexOf(null) : game.turn
    const view = game.view(seat)
    const levels = game.active.map((j) => roster[j])
    const action =
      strong && view.active[seat] === 0
        ? calling
          ? learnedCall(view.hand, levels.length)
          : levels.length === 2
            ? botMove(view, levels, actual)
            : neuralPlay(
                view.hand,
                view.trick,
                {
                  seat,
                  calls: view.calls,
                  won: view.won,
                  info: observations(levels.length, [...view.played, ...view.trick]),
                },
                model,
              )
        : botMove(view, levels, actual)
    if (
      !row &&
      seat === 0 &&
      view.size === size &&
      calling === atCall &&
      view.played.length === target * count
    ) {
      if (proxy) levels[0] = null
      const search = createSearch(view, levels, simulation, action)
      if (search.warmup) for (let t = 0; t < 512; t++) search.warmup()
      for (let t = 0; t < trials; t++) {
        search.add(futureScores(size, levels, simulation, view.profiles))
        if (search.finished) break
      }
      const result = search.results().rows[0]
      row = {
        count,
        atCall,
        proxy,
        strong,
        size,
        win: result.win,
        neutral: result.neutral[0],
        exact: result.exact,
      }
    }
    if (calling) game.call(seat, action)
    else game.play(seat, action)
  }
  const round = game.results[game.rounds - size]
  row.winner = Number(game.finalists[0] === 0)
  row.hit = Number(round.calls[0] === round.won[0])
  rows.push(row)
  if ((i + 1) % 500 === 0) console.log('Completed', i + 1)
}
function measure(set, key, bins = false) {
  const groups = Array.from({ length: 10 }, () => ({ n: 0, sum: 0, hits: 0 }))
  let brier = 0,
    predicted = 0,
    observed = 0,
    loss = 0
  for (const row of set) {
    const y = key === 'exact' ? row.hit : row.winner
    const p = Math.min(1, Math.max(0, row[key]))
    const g = groups[Math.min(9, Math.floor(p * 10))]
    g.n++
    g.sum += p
    g.hits += y
    predicted += p
    observed += y
    brier += (p - y) ** 2
    loss -= Math.log(Math.max(1e-6, y ? p : 1 - p))
  }
  const n = set.length
  if (bins)
    console.table(
      groups.map(({ n, sum, hits }, i) => {
        if (!n) return { bin: i * 10, n }
        const y = hits / n,
          d = 1 + 3.8416 / n,
          c = (y + 1.9208 / n) / d
        const margin = (1.96 * Math.sqrt((y * (1 - y)) / n + 0.9604 / n ** 2)) / d
        return { bin: i * 10, n, expected: sum / n, observed: y, lower: c - margin, upper: c + margin }
      }),
    )
  return {
    n,
    predicted: predicted / n,
    observed: observed / n,
    brier: brier / n,
    logLoss: loss / n,
    ece: groups.reduce((s, g) => s + Math.abs(g.sum - g.hits), 0) / n,
  }
}
console.log({ games, trials, hard, mixed })
for (const key of ['win', 'exact', 'neutral']) {
  console.log(key, measure(rows, key, key !== 'neutral'))
  const slices = {
    bidding: (r) => r.atCall,
    play: (r) => !r.atCall,
    knownCPU: (r) => !r.proxy,
    humanProxy: (r) => r.proxy,
    late: (r) => r.size <= 3,
  }
  if (mixed) {
    delete slices.knownCPU
    delete slices.humanProxy
    slices.learned = (r) => r.strong
    slices.formula = (r) => !r.strong
  }
  for (const n of [3, 4, 5, 6]) slices[n + ' seats'] = (r) => r.count === n
  console.table(
    Object.fromEntries(Object.entries(slices).map(([k, f]) => [k, measure(rows.filter(f), key)])),
  )
}
