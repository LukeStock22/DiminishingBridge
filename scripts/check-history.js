import { playGame } from './value-games.js'
import { seeded } from '../public/model.js'
import { observeAction, estimate } from './history-prediction.js'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const confirm = process.argv.includes('--confirm')
const counts = {},
  results = { hit: [], push: [], ruff: [] }
for (let i = 0; i < (confirm ? 64000 : 32000); i++) {
  const id = (confirm ? 1000000 : 800000) + i
  const rng = seeded(Math.imul(id, 798731) + 65123)
  const size = 3 + Math.floor(rng() * (Math.floor(52 / (3 + (i % 4))) - 3))
  const records = {}
  let before
  playGame(
    id,
    null,
    (v, a) => {
      if (v.phase === 'play' && v.size === size) {
        before = v.profiles[0].exact
        observeAction(v, a, records)
      }
      if (v.phase === 'call' && v.size === size - 1) records.hit.outcome = v.profiles[0].exact - before
    },
    'behavior',
  )
  for (const [event, row] of Object.entries(records)) {
    assert([0, 1].includes(row.outcome))
    if (confirm && event === 'push') row.personal = row.personal.split(',')[0]
    if (i < (confirm ? 48000 : 24000)) {
      for (const key of [row.base, row.personal]) {
        const cell = (counts[key] ??= [0, 0])
        cell[0] += row.outcome
        cell[1]++
      }
    } else
      results[event].push(
        estimate(counts, row, confirm && event === 'push' ? 100 : 25).map((p) => (p - row.outcome) ** 2),
      )
  }
  if (i % 4000 === 3999) console.log('games', i + 1)
}
mkdirSync('experiments', { recursive: true })
writeFileSync(
  confirm ? 'experiments/history-fit-confirm.json' : 'experiments/history-fit.json',
  JSON.stringify(counts),
)
for (const [event, rows] of Object.entries(results)) {
  const n = rows.length
  const [base, personal] = [0, 1].map((i) => rows.reduce((s, r) => s + r[i], 0) / n)
  const delta = personal - base
  const margin =
    1.96 * Math.sqrt(rows.reduce((s, [a, b]) => s + (b - a - delta) ** 2, 0) / (n * (n - 1)))
  console.log(JSON.stringify({ event, n, base, personal, delta, margin }))
}
