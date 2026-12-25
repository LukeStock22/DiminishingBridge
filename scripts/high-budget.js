import { mkdirSync, readFileSync, existsSync, writeFileSync, renameSync } from 'node:fs'
import assert from 'node:assert/strict'
import { playGame } from './value-games.js'
import { createSearch, futureScores, seeded } from '../public/model.js'
import { equity } from '../public/game-value.js'
import second from '../public/value-v2.js'
import { displayShares, validationShare } from './table-evidence.js'
import { share } from '../public/dynamic-share.js'
import weights from '../public/dynamic-weights.js'
import { mixedChance } from './table-evidence.js'
import { measure } from './check-joint.js'

const third = process.argv.includes('--v3')
const baseline = (i) => 'experiments/high-budget/' + i + '.json'
const dir = third ? 'experiments/high-budget-v3' : 'experiments/high-budget'
mkdirSync(dir, { recursive: true })
const path = (i) => dir + '/' + i + '.json'
const checkpoints = [384, 10000, 100000]
const worker = process.argv[2]
const target = 1024
if (worker === 'report') {
  const games = []
  // Report only complete balanced blocks, never the fastest games.
  for (let i = 0; i < target && existsSync(path(i)); i++) games.push(JSON.parse(readFileSync(path(i))))
  const n = Number(
    process.argv.slice(3).find((arg) => arg !== '--v3') ?? Math.floor(games.length / 16) * 16,
  )
  if (n === 0 && games.length < 16) {
    console.log('Waiting for the first complete 16-game block.')
    process.exit(0)
  }
  assert(n >= 16 && n % 16 === 0 && n <= games.length)
  for (const k of checkpoints) {
    if (third) {
      const rows = games.slice(0, n).map((g) => ({ ...g, ...g.snapshots[k] }))
      for (const [base, candidate] of [
        ['value', 'v3'],
        ['dynamic', 'dynamicV3'],
        ['equity', 'dynamicV3'],
      ]) {
        const paired = rows.map((r) => ({ ...r, equity: r[base] }))
        console.log(JSON.stringify({ k, base, candidate, ...measure(paired, (r) => r[candidate]) }))
      }
      continue
    }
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
  const model = third ? (await import('../experiments/value-v3-64w-48000.js')).default : second
  const counts = third && JSON.parse(readFileSync('research/table-counts.json'))
  for (let i = Number(worker); i < target; i += 4) {
    if (existsSync(path(i))) continue
    if (third && !existsSync(baseline(i))) break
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
        if (!cache.has(key)) cache.set(key, equity(standing, view.profiles, size - 1, model.weights))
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
    if (third) {
      // Reuse the frozen blend unchanged to test transfer to the new network.
      const old = JSON.parse(readFileSync(baseline(i)))
      assert.deepEqual(
        [old.id, old.winningSeat, old.size, old.bid, old.balanced],
        [id, winningSeat, size, bid, balanced],
      )
      const p = mixedChance(view.profiles, counts)
      for (const trials of checkpoints) {
        const { equity, value, effective } = old.snapshots[trials]
        assert.deepEqual(snapshots[trials].equity, equity)
        assert.equal(snapshots[trials].effective, effective)
        const v3 = snapshots[trials].value
        const blend = (second) =>
          displayShares(equity, second, share({ equity, second, bid, p, size, trials }, weights))
        snapshots[trials] = { equity, value, v3, dynamic: blend(value), dynamicV3: blend(v3) }
      }
    }
    writeFileSync(path(i) + '.tmp', JSON.stringify({ id, balanced, bid, size, winningSeat, snapshots }))
    renameSync(path(i) + '.tmp', path(i))
    console.log(i, size)
  }
}
