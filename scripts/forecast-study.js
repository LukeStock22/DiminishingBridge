// Independent game IDs for fitting, model comparison, expansion and high-budget confirmation.
import { mkdirSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
import { playGame } from './value-games.js'
import { seeded, createSearch, futureScores } from '../public/model.js'
import { equity } from '../public/game-value.js'
import v2 from '../public/value-v2.js'
import v3 from '../research/value-v3-64w-48000.js'
import { mixedChance } from '../public/table-evidence.js'
import counts from '../public/table-counts.js'
import { style } from '../public/opponents.js'

const groups = {
  deep: [6300000, 1024, 100000],
  ensemble: [6100000, 8192, 384],
  expansion: [6200000, 2000, 384],
  fit: [5100000, 4096, 384],
  check: [5200000, 4096, 384],
  wide: [5300000, 2000, 384],
  confirm: [5400000, 1024, 100000],
}
const [group, worker] = process.argv.slice(2)
const [start, n, budget] = groups[group]
const dir = 'experiments/odds-' + group
mkdirSync(dir, { recursive: true })
const shard = Number(worker)
assert([0, 1, 2, 3].includes(shard))
// Backfill from the far end while earlier workers finish their current blocks.
const reverse = process.argv.includes('--reverse')
for (let offset = 0; offset < n; offset += 4) {
  const j = (reverse ? n - 4 - offset : offset) + shard
  const i = j - shard + ((shard + Math.floor(j / 4)) % 4)
  const file = dir + '/' + i + '.json'
  if (existsSync(file)) continue
  // Each block rotates seat counts, so i - 4 belongs to a different worker.
  const previous = j - shard - 4 + ((shard + Math.floor(j / 4) - 1) % 4)
  if (reverse && j >= 4 && existsSync(dir + '/' + previous + '.json')) break
  const wide = group === 'wide' || group === 'expansion'
  const count = wide ? [2, 7, 8, 9, 10][i % 5] : 3 + (i % 4)
  const block = Math.floor(i / (wide ? 5 : 4))
  const balanced = !!(block & 1),
    bid = !!(block & 2)
  const id = start + i
  const random = seeded(Math.imul(id, 298813) + 15233)
  const size = 2 + Math.floor(random() * (Math.floor(52 / count) - 1))
  const target = bid ? 0 : Math.floor(random() * (size - 1))
  let position
  const winningSeat = playGame(
    id,
    null,
    (view, action) => {
      if (view.size === size && (view.phase === 'call') === bid && view.played.length === target * count)
        position = { view, action }
    },
    balanced,
    undefined,
    count,
  )
  const { view, action } = position
  const seats = view.calls.map(() => null)
  const search = createSearch(view, seats, random, action)
  if (search.warmup) for (let k = 0; k < Math.min(1024, budget); k++) search.warmup()
  const sums = [v2, v3].map(() => seats.map(() => 0)),
    cache = new Map()
  let mass = 0
  function observe(_, standing, weight) {
    const key = standing.join(',')
    let values = cache.get(key)
    if (!values) {
      values = [v2, v3].map((m) => equity(standing, view.profiles, size - 1, m.weights))
      cache.set(key, values)
    }
    mass += weight
    for (let k = 0; k < 2; k++) for (let a = 0; a < count; a++) sums[k][a] += weight * values[k][a]
  }
  const snapshots = {}
  for (let trials = 1; trials <= budget; trials++) {
    search.add(futureScores(size, seats, random), false, undefined, observe)
    if (trials === 32 || trials === 384 || trials === budget) {
      const [second, third] = sums.map((s) => s.map((x) => x / mass))
      snapshots[trials] = { second, third, equity: search.results().rows[0].equity }
    }
  }
  const p = mixedChance(view.profiles, counts)
  const history = view.profiles.map((profile) => {
    const { strong, shift, ruff, push } = style(profile)
    return [
      strong - 0.5,
      shift,
      ruff - 0.5,
      push - 1 / 6,
      (profile.exact + 2) / (profile.rounds + 4) - 0.5,
    ]
  })
  const tmp = file + '.' + process.pid + '.tmp'
  writeFileSync(
    tmp,
    JSON.stringify({ id, size, bid, balanced, p, winningSeat, history, snapshots }),
  )
  renameSync(tmp, file)
}
