// Full-game holdout. All seats use the same bidder. Change only seat zero's
// card network and restart the deal stream for its paired game.
import { readFileSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { deal, leader, points } from '../public/rules.js'
import { learnedCall } from '../public/bidding.js'
import { finish, seeded } from '../public/strategy.js'
import active from '../public/play-weights.js'

const [file, games = '10000', seed = '14288817'] = process.argv.slice(2)
const n = Number(games)
assert(
  file && Number.isSafeInteger(n) && n > 1 && Number.isSafeInteger(Number(seed)),
  'Expected generation JSON path, game count and seed',
)
const { generation, model } = JSON.parse(readFileSync(file, 'utf8'))
assert([32, 44].includes(model.inputs ?? 32) && [16, 32].includes(model.width ?? 16))
assert(
  model.weights.length === ((model.inputs ?? 32) + 1) * (model.width ?? 16) + 1 &&
    model.weights.every(Number.isFinite),
)

function play(network, dealSeed) {
  const rng = seeded(dealSeed)
  let seats = [0, 1, 2, 3]
  const scores = seats.map(() => 0)
  for (let size = 13; seats.length > 1; size = Math.max(1, size - 1)) {
    const hands = deal(seats.length, size, rng)
    const calls = hands.map((h) => learnedCall(h, seats.length))
    const lineup = seats.map((seat) => (seat === 0 ? network : active))
    const won = finish(
      hands,
      calls,
      seats.map(() => 0),
      leader(calls, rng),
      [],
      rng,
      [],
      undefined,
      undefined,
      { lineup },
    )
    seats.forEach((seat, i) => (scores[seat] += points(calls[i], won[i])))
    if (size === 1) {
      const best = Math.max(...seats.map((s) => scores[s]))
      seats = seats.filter((s) => scores[s] === best)
    }
  }
  return Number(seats[0] === 0)
}
let baseWins = 0,
  candidateWins = 0,
  changed = 0
for (let i = 0; i < n; i++) {
  const dealSeed = Number(seed) + Math.imul(i, 728381)
  const a = play(active, dealSeed),
    b = play(model, dealSeed)
  baseWins += a
  candidateWins += b
  changed += Number(a !== b)
}
const gain = (candidateWins - baseWins) / n
const margin = 1.96 * Math.sqrt((changed / n - gain ** 2) / (n - 1))
const report = {
  generation,
  base: active.generation,
  games: n,
  seed: Number(seed),
  baseWins,
  candidateWins,
  changed,
  gain,
  margin,
}
console.log(report)
if (file.startsWith('experiments/'))
  writeFileSync(
    file.replace(/\.json$/, '') + '.holdout-' + Number(seed) + '.json',
    JSON.stringify(report, null, 2) + '\n',
  )
