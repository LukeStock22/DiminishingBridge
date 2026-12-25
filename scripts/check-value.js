import { forecast } from './value-search.js'
import { playGame } from './value-games.js'
import { measure } from './check-joint.js'
import { seeded } from '../public/model.js'
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const n = Number(process.argv[2] || 1600),
  trials = Number(process.argv[3] || 96)
const file = 'experiments/value-forecasts-' + n + '-' + trials + '.jsonl'
mkdirSync('experiments', { recursive: true })
writeFileSync(file, '', { flag: 'wx' })
const rows = []
for (let i = 0; i < n; i++) {
  const id = (process.argv.includes('--confirm') ? 90000 : 70000) + i,
    balanced = !!(i & 4),
    bidding = !!(i & 8)
  const rng = seeded(Math.imul(id, 298813) + 15233)
  const size = 2 + Math.floor(rng() * (Math.floor(52 / (3 + (i % 4))) - 1))
  const target = bidding ? 0 : Math.floor(rng() * size)
  let position
  const winningSeat = playGame(
    id,
    null,
    (view, action) => {
      if (
        view.size === size &&
        (view.phase === 'call') === bidding &&
        view.played.length === target * view.calls.length
      )
        position = { view, action }
    },
    balanced,
  )
  const { view, action } = position,
    seed = Math.floor(rng() * 2 ** 32)
  const [base] = forecast(view, trials, seed, false, action)
  const [next] = forecast(view, trials, seed, true, action)
  const row = {
    id,
    balanced,
    bidding,
    winningSeat,
    equity: base.equity,
    value: base.value,
    calibrated: base.calibrated,
    blend: next.blend,
    updated: next.equity,
  }
  rows.push(row)
  appendFileSync(file, JSON.stringify(row) + '\n')
  if (rows.length % 100 === 0) console.log('completed', rows.length)
}
assert(rows.length === n)
for (const group of ['all', 'balanced', 'mixed', 'bidding', 'card']) {
  const subset = rows.filter(
    (r) =>
      group === 'all' ||
      (group === 'balanced'
        ? r.balanced
        : group === 'mixed'
          ? !r.balanced
          : group === 'bidding'
            ? r.bidding
            : !r.bidding),
  )
  for (const key of ['value', 'calibrated', 'updated', 'blend'])
    console.log(JSON.stringify({ group, key, ...measure(subset, (r) => r[key]) }))
}
