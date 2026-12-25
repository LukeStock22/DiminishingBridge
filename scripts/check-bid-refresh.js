import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { learnedCall } from '../public/bidding.js'
import live from '../public/weights.js'
import { estimateCall, finish, seeded } from '../public/strategy.js'
import { deal, leader, points } from '../public/rules.js'

const candidate = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const n = Number(process.argv[3] || 5000)
const seed = Number(process.argv[4] || 92301171)
assert(candidate.weights.length === live.weights.length && Number.isInteger(n) && n > 1)

function play(model, count, mixed, gameSeed) {
  const rng = seeded(gameSeed)
  const rounds = Math.floor(52 / count)
  const scores = Array(count).fill(0)
  let seats = scores.map((_, i) => i),
    hits = 0,
    bids = 0,
    roundPoints = 0
  for (let round = 0; seats.length > 1; round++) {
    const size = Math.max(1, rounds - round)
    const hands = deal(seats.length, size, rng)
    // Separate shuffle and play streams so diverging choices preserve the next deal.
    const random = seeded(Math.floor(rng() * 2 ** 32))
    const neural = seats.map((id) => !mixed || id % 2 === 0)
    const calls = hands.map((h, i) =>
      neural[i]
        ? learnedCall(h, seats.length, seats[i] === 0 ? model : live)
        : estimateCall(h, seats.length),
    )
    const levels = neural.map((v) => (v ? 'Hard' : 'Medium'))
    const won = finish(
      hands,
      calls,
      seats.map(() => 0),
      leader(calls, random),
      [],
      random,
      levels,
      undefined,
      undefined,
      { styles: seats.map(() => null), strong: neural },
    )
    seats.forEach((id, i) => (scores[id] += points(calls[i], won[i])))
    if (round < rounds) {
      hits += Number(calls[0] === won[0])
      bids += calls[0]
    }
    if (size === 1) {
      const top = Math.max(...scores)
      seats = seats.filter((id) => scores[id] === top)
    }
    if (round === rounds - 1) roundPoints = scores[0]
  }
  return {
    win: Number(seats[0] === 0),
    hit: hits / rounds,
    points: roundPoints / rounds,
    bid: bids / rounds,
  }
}

for (const [count, mixed] of process.argv.includes('--four')
  ? [
      [4, false],
      [4, true],
    ]
  : [
      [4, false],
      [4, true],
      [3, false],
      [6, false],
      [8, false],
      [2, false],
      [5, false],
      [7, false],
      [9, false],
      [10, false],
    ]) {
  const random = seeded(seed + count * 139787 + Number(mixed))
  const rows = Array.from({ length: n }, () => {
    const gameSeed = Math.floor(random() * 2 ** 32)
    return [live, candidate].map((model) => play(model, count, mixed, gameSeed))
  })
  const report = { count, mixed, n, seed }
  for (const key of ['win', 'points', 'hit', 'bid']) {
    const base = rows.reduce((s, [a]) => s + a[key], 0) / n
    const d = rows.map(([a, b]) => b[key] - a[key])
    const change = d.reduce((s, v) => s + v, 0) / n
    const margin = 1.96 * Math.sqrt(d.reduce((s, v) => s + (v - change) ** 2, 0) / (n * (n - 1)))
    report[key] = { base, change, margin }
  }
  console.log(JSON.stringify(report, (_, v) => (typeof v === 'number' ? +v.toFixed(6) : v)))
}
