import { readFileSync, writeFileSync, existsSync, mkdirSync, renameSync } from 'node:fs'
import { game } from './game-strategy.js'
import { seeded, chooseCard } from '../public/strategy.js'
import { policy } from './multi-focus.js'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
const [study, worker] = process.argv.slice(2)
const config = {
  combined: [11000000, 32000],
  isolated: [13000000, 12000],
  repeat: [15000000, 32000],
  mixed: [17000000, 16000],
  mirror: [19000000, 16000],
}
assert(Object.hasOwn(config, study))
const [base, total] = config[study]
const stages = study === 'isolated' ? [3, 4, 5] : [0]
const dir = 'experiments/specialists-' + study + '/'
mkdirSync(dir, { recursive: true })
const counts = [4, 3, 5, 6, 2, 7, 8, 9, 10]
const batch = 1000
const paths = (seats, i) => dir + seats + '-' + i + '.json'
function specs(seats) {
  const models = {}
  const hash = createHash('sha256')
  for (const k of [3, 4, 5]) {
    const bytes = readFileSync('research/specialists/' + seats + '-' + k + '.json')
    hash.update(bytes)
    models[k] = JSON.parse(bytes)
    assert.equal(models[k].seats, seats)
    assert.equal(models[k].left, k)
  }
  return { models, id: hash.digest('hex') }
}
// Key rival randomness to seat and trick so one switch never shifts the next deal.
const incumbent = policy({}, 0.01)
function mixed(seed, seats) {
  const random = seeded(seed ^ 0x4783c343)
  const roster = Array.from({ length: seats }, () => Math.floor(random() * 3))
  return (hand, pile, ctx, scores, size) => {
    const { seat, calls, won } = ctx
    if (!roster[seat]) return incumbent(hand, pile, ctx, scores, size)
    const stream = seeded(seed ^ Math.imul((size * 32 + hand.length) * 16 + seat, 0x7a171a7b))
    return chooseCard(hand, pile, calls[seat] - won[seat], seats, stream, roster[seat] === 2, ctx)
  }
}
function result(seats, i, models, id) {
  const mirror = policy(models, 0.01)
  const rows = stages.map((left) => ({
    seats,
    left,
    id,
    n: batch,
    live: 0,
    gained: 0,
    lost: 0,
    swaps: [0, 0, 0],
  }))
  const policies = rows.map((r) =>
    policy(r.left ? { [r.left]: models[r.left] } : models, 0.01, (k) => r.swaps[k - 3]++),
  )
  for (let j = 0; j < batch; j++) {
    const seed = Math.imul(base + seats * 100000 + i * batch + j, 159733) + 735193
    const rivals = study === 'mixed' ? mixed(seed, seats) : study === 'mirror' ? mirror : null
    // Rotate the tested seat on the independent repeat to detect seat-specific effects.
    const actor = study === 'repeat' ? (i * batch + j) % seats : 0
    const won = (candidate) => game(seed, seats, candidate, null, null, null, rivals, actor) === actor
    const a = won(null)
    rows.forEach((r, k) => {
      const b = won(policies[k])
      r.live += Number(a)
      r.gained += Number(b && !a)
      r.lost += Number(a && !b)
    })
  }
  const file = paths(seats, i)
  writeFileSync(file + '.tmp', JSON.stringify(rows))
  renameSync(file + '.tmp', file)
}
if (worker === 'report') {
  const data = []
  for (const count of counts) {
    const { id } = specs(count)
    for (let i = 0; i < total / batch; i++) {
      const rows = JSON.parse(readFileSync(paths(count, i)))
      assert.equal(rows.length, stages.length)
      rows.forEach((row, k) => {
        assert(row.seats === count && row.id === id && row.n === batch && row.left === stages[k])
        data.push(row)
      })
    }
  }
  for (const left of stages)
    for (const count of [...counts, 0]) {
      const rows = data.filter((r) => r.left === left && (!count || r.seats === count))
      const sum = (k) => rows.reduce((s, r) => s + r[k], 0)
      const n = sum('n'),
        gained = sum('gained'),
        lost = sum('lost'),
        live = sum('live')
      const gain = (gained - lost) / n
      const swaps = [0, 1, 2].map((k) => rows.reduce((s, r) => s + r.swaps[k], 0))
      const margin = 1.96 * Math.sqrt(((gained + lost) / n - gain ** 2) / (n - 1))
      console.log(JSON.stringify({ count, left, n, live, gained, lost, gain, margin, swaps }))
    }
} else {
  const shard = Number(worker)
  assert([0, 1, 2, 3].includes(shard))
  for (const count of counts) {
    const { models, id } = specs(count)
    for (let i = shard; i < total / batch; i += 4)
      if (!existsSync(paths(count, i))) result(count, i, models, id)
  }
}
