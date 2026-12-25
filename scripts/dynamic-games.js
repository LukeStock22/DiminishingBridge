import { playGame } from './value-games.js'
import { seeded, createSearch, futureScores } from '../public/model.js'
import { equity } from '../public/game-value.js'
import model from '../public/value-v2.js'
import { mixedChance } from './table-evidence.js'
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync } from 'node:fs'
import assert from 'node:assert/strict'
const counts = JSON.parse(readFileSync('research/table-counts.json'))
const confirm = process.argv.includes('--confirm')
const out = confirm ? 'experiments/dynamic-confirm' : 'experiments/dynamic'
const budget = confirm ? 1024 : 384
mkdirSync(out, { recursive: true })
const shard = Number(process.argv[2])
assert([0, 1, 2, 3].includes(shard))
for (let index = shard; index < (confirm ? 8192 : 4800); index += 4) {
  const i = confirm ? index - shard + ((shard + Math.floor(index / 4)) % 4) : index
  const file = out + '/' + i + '.json'
  if (existsSync(file)) continue
  const id = (confirm ? 4000000 : 1500000) + i
  const balanced = !!(i & 4),
    bid = !!(i & 8)
  const random = seeded(Math.imul(id, 298813) + 15233)
  const size = 2 + Math.floor(random() * (Math.floor(52 / (3 + (i % 4))) - 1))
  const target = bid ? 0 : Math.floor(random() * (size - 1))
  let position
  const winningSeat = playGame(
    id,
    null,
    (view, action) => {
      if (
        view.size === size &&
        (view.phase === 'call') === bid &&
        view.played.length === target * view.calls.length
      )
        position = { view, action }
    },
    balanced,
  )
  const { view, action } = position
  const seats = view.calls.map(() => null)
  const search = createSearch(view, seats, random, action)
  if (search.warmup) for (let k = 0; k < budget; k++) search.warmup()
  const sum = seats.map(() => 0),
    snapshots = {}
  let total = 0
  for (let t = 1; t <= budget; t++) {
    const extra = futureScores(size, seats, random)
    search.add(extra, false, ({ scores, weight }) => {
      const standing = scores.map((s, j) => s - extra[j])
      const p = equity(standing, view.profiles, size - 1, model.weights)
      total += weight
      p.forEach((v, j) => (sum[j] += weight * v))
    })
    if ([32, 96, 384, 1024].includes(t)) {
      const { rows, effective } = search.results()
      snapshots[t] = { equity: rows[0].equity, second: sum.map((x) => x / total), effective }
    }
  }
  const p = mixedChance(view.profiles, counts)
  writeFileSync(file + '.tmp', JSON.stringify({ id, balanced, bid, size, p, winningSeat, snapshots }))
  renameSync(file + '.tmp', file)
}
