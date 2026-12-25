import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import first from '../public/value-weights.js'
import second from '../public/value-v2.js'
import blind from '../public/value-v2-blind.js'
import { playGame } from './value-games.js'
import { measure } from './check-joint.js'
import { candidates, mixedChance, fitShare, displayShares, validationShare } from './table-evidence.js'
import { seeded, createSearch, futureScores } from '../public/model.js'

const counts = JSON.parse(readFileSync('research/table-counts.json'))
const models = { first, second, blind, counts }
const keys = ['first', 'second', 'blind', 'gated']
const shard = process.argv[2]
mkdirSync('experiments', { recursive: true })
const confirm = process.argv.includes('--confirm')
const trials = confirm ? 384 : 192
const n = confirm ? 1200 : 600
const path = (s) => 'experiments/value-v2-' + (confirm ? 'confirm-' : 'check-') + s + '.jsonl'
if (shard === 'report') {
  const rows = [0, 1, 2, 3].flatMap((i) =>
    readFileSync(path(i), 'utf8')
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line)),
  )
  assert.equal(new Set(rows.map((r) => r.id)).size, 4 * n)
  assert.equal(rows.length, 4 * n)
  if (!confirm) console.log('fit', fitShare(rows))
  if (confirm) {
    keys.push('display')
    for (const row of rows) row.display = displayShares(row.equity, row.second, validationShare)
  }
  for (const baseline of ['first', 'blind'])
    console.log(
      'second vs',
      baseline,
      JSON.stringify(
        measure(
          rows.map((r) => ({ ...r, equity: r[baseline] })),
          (r) => r.second,
        ),
      ),
    )
  console.log(
    'style Brier',
    rows.reduce((s, r) => s + (r.p - Number(!r.balanced)) ** 2, 0) / rows.length,
  )
  for (const group of ['all', 'mixed', 'balanced', 'bid', 'play']) {
    const subset = rows.filter(
      (r) =>
        group === 'all' ||
        (group === 'balanced'
          ? r.balanced
          : group === 'mixed'
            ? !r.balanced
            : group === 'bid'
              ? r.bid
              : !r.bid),
    )
    for (const key of keys)
      console.log(JSON.stringify({ group, key, ...measure(subset, (r) => r[key]) }))
  }
} else {
  assert(['0', '1', '2', '3'].includes(shard))
  const file = path(shard)
  writeFileSync(file, '', { flag: 'wx' })
  for (let j = 0; j < n; j++) {
    const i = Number(shard) * n + j
    const id = (confirm ? 500000 : 400000) + i,
      balanced = !!(i & 4),
      bid = !!(i & 8)
    const rng = seeded(Math.imul(id, 298813) + 15233)
    const size = 2 + Math.floor(rng() * (Math.floor(52 / (3 + (i % 4))) - 1))
    const target = bid ? 0 : Math.floor(rng() * size)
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
    const search = createSearch(view, seats, rng, action)
    if (search.warmup) for (let k = 0; k < trials; k++) search.warmup()
    const row = { id, balanced, bid, winningSeat, p: mixedChance(view.profiles, counts) }
    for (const key of keys) row[key] = seats.map(() => 0)
    let total = 0
    for (let k = 0; k < trials; k++) {
      const extra = futureScores(size, seats, rng)
      search.add(extra, false, ({ weight, scores }) => {
        const predictions = candidates(
          scores.map((s, i) => s - extra[i]),
          view.profiles,
          size - 1,
          models,
        )
        total += weight
        for (const key of keys) predictions[key].forEach((p, i) => (row[key][i] += p * weight))
      })
      if (search.finished) break
    }
    row.equity = search.results().rows[0].equity
    for (const key of keys) row[key] = row[key].map((v) => v / total)
    appendFileSync(file, JSON.stringify(row) + '\n')
  }
}
