import { mkdirSync, readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
import { playGame } from './value-games.js'
import { createSearch, futureScores, seeded } from '../public/model.js'
import { equity } from '../public/game-value.js'
import second from '../public/value-v2.js'
import { displayShares, validationShare } from './table-evidence.js'
import { measure } from './check-joint.js'

const dir = 'experiments/high-budget'
mkdirSync(dir, { recursive: true })
const path = (i) => dir + '/' + i + '.json'
const checkpoints = [384, 10000, 100000]
const worker = process.argv[2]
const target = 1024
if (worker === 'report') {
  const games = []
  // Report only complete balanced blocks, never the fastest games.
  for (let i = 0; i < target && existsSync(path(i)); i++) games.push(JSON.parse(readFileSync(path(i))))
  const n = Number(process.argv[3] ?? Math.floor(games.length / 16) * 16)
  assert(n >= 16 && n % 16 === 0 && n <= games.length)
  for (const k of checkpoints) {
    if (k < 100000) {
      const meanShiftPP = {}
      for (const key of ['equity', 'value', 'blend']) {
        meanShiftPP[key] =
          (games
            .slice(0, n)
            .reduce(
              (sum, g) => sum + Math.abs(g.snapshots[k][key][0] - g.snapshots[100000][key][0]),
              0,
            ) *
            100) /
          n
      }
      console.log(JSON.stringify({ n, k, meanShiftPP }))
    }
    const rows = games.slice(0, n).map((g) => ({ ...g, ...g.snapshots[k] }))
    for (const key of ['value', 'blend'])
      console.log(JSON.stringify({ k, key, ...measure(rows, (r) => r[key]) }))
  }
} else {
  assert(['0', '1', '2', '3'].includes(worker))
  for (let i = Number(worker); i < target; i += 4) {
    if (existsSync(path(i))) continue
    const id = 600000 + i,
      balanced = !!(i & 4),
      bid = !!(i & 8)
    const rng = seeded(Math.imul(id, 298813) + 15233)
    const size = 2 + Math.floor(rng() * (Math.floor(52 / (3 + (i % 4))) - 1))
    const targetTrick = bid ? 0 : Math.floor(rng() * (size - 1))
    let position
    const winningSeat = playGame(
      id,
      null,
      (view, action) => {
        if (
          view.size === size &&
          (view.phase === 'call') === bid &&
          view.played.length === targetTrick * view.calls.length
        )
          position = { view, action }
      },
      balanced,
    )
    const { view, action } = position
    const seats = view.calls.map(() => null)
    const search = createSearch(view, seats, rng, action)
    if (search.warmup) for (let t = 0; t < 1024; t++) search.warmup()
    const sum = seats.map(() => 0),
      cache = new Map(),
      snapshots = {}
    let total = 0
    for (let k = 1; k <= 100000; k++) {
      const extra = futureScores(size, seats, rng)
      search.add(extra, false, ({ scores, weight }) => {
        const standing = scores.map((s, i) => s - extra[i])
        const key = standing.join(',')
        if (!cache.has(key)) cache.set(key, equity(standing, view.profiles, size - 1, second.weights))
        cache.get(key).forEach((p, i) => (sum[i] += weight * p))
        total += weight
      })
      if (checkpoints.includes(k)) {
        const result = search.results()
        assert.equal(result.trials, k)
        const simulation = result.rows[0].equity
        const value = sum.map((s) => s / total)
        snapshots[k] = {
          equity: simulation,
          value,
          blend: displayShares(simulation, value, validationShare),
          effective: result.effective,
        }
      }
    }
    writeFileSync(path(i) + '.tmp', JSON.stringify({ id, balanced, bid, size, winningSeat, snapshots }))
    renameSync(path(i) + '.tmp', path(i))
    console.log(i, size)
  }
}
