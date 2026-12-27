import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { game } from './game-strategy.js'
import { challenger } from './focus-cards.js'
import assert from 'node:assert/strict'

const { trees, threshold } = JSON.parse(readFileSync('research/focus-trees.json'))
const choose = challenger(trees, threshold)
const dir = 'experiments/focus/'
mkdirSync(dir, { recursive: true })
const shard = process.argv[2]
const seats = [2, 3, 4, 5, 6, 7, 8, 9, 10]
if (shard === 'report') {
  const results = [0, 1, 2, 3].flatMap((i) => JSON.parse(readFileSync(dir + 'repeat-' + i + '.json')))
  for (const size of [...seats, 0]) {
    const group = results.filter((r) => !size || r.seats === size)
    const sum = (k) => group.reduce((a, r) => a + r[k], 0)
    const n = sum('n'),
      wins = sum('wins'),
      losses = sum('losses'),
      live = sum('live')
    const gain = (wins - losses) / n
    console.log(
      size,
      n,
      live,
      live + wins - losses,
      wins,
      losses,
      gain,
      1.96 * Math.sqrt(((wins + losses) / n - gain ** 2) / (n - 1)),
    )
  }
} else {
  assert(['0', '1', '2', '3'].includes(shard))
  const results = []
  for (const count of seats) {
    const r = { seats: count, n: count === 4 ? 2000 : 1000, wins: 0, losses: 0, live: 0 }
    for (let i = 0; i < r.n; i++) {
      const seed = 712911939 + Math.imul(100000 + count * 10000 + i * 4 + Number(shard), 937121)
      const a = game(seed, count) === 0,
        b = game(seed, count, choose) === 0
      r.live += Number(a)
      r.wins += Number(b && !a)
      r.losses += Number(a && !b)
    }
    results.push(r)
    console.log(count)
  }
  writeFileSync(dir + 'repeat-' + shard + '.json', JSON.stringify(results))
}
