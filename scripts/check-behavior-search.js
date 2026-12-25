import { playGame } from './value-games.js'
import { createSearch, seeded, futureScores } from '../public/model.js'
import { replayEvidence } from '../public/replay-evidence.js'
import { calibratedProfile } from './behavior-search.js'
import { measure } from './check-joint.js'
import { deck } from '../public/rules.js'
import { mkdirSync, appendFileSync, writeFileSync } from 'node:fs'

const file = 'experiments/behavior-search.jsonl'
mkdirSync('experiments', { recursive: true })
writeFileSync(file, '', { flag: 'wx' })
const rows = []
for (let i = 0; i < 1200; i++) {
  const id = 3200000 + i,
    n = 3 + (i % 4)
  const rng = seeded(Math.imul(id, 832413) + 7891)
  const size = 3 + Math.floor(rng() * (Math.floor(52 / n) - 3))
  const target = 1 + Math.floor(rng() * (size - 2))
  let position, truth
  const selected = (v) =>
    v.me === 0 && v.phase === 'play' && v.size === size && v.played.length === target * n
  const winningSeat = playGame(
    id,
    null,
    (v, a) => {
      if (selected(v)) position = { view: v, action: a }
    },
    'behavior',
    (history) => {
      truth = history.find((r) => selected(r.before)).before.known
    },
  )
  const { view: v, action } = position
  const seen = new Set([...v.hand, ...v.played.map((p) => p.card), ...v.trick.map((p) => p.card)])
  const unseen = deck.filter((c) => !seen.has(c))
  const levels = v.calls.map(() => null)
  const seed = Math.floor(rng() * 2 ** 32)
  const strategies = ['live', 'profile', 'replay', 'both'].map((key) => {
    const search = createSearch(
      v,
      levels,
      seeded(seed),
      action,
      ['replay', 'both'].includes(key) ? replayEvidence : undefined,
      ['profile', 'both'].includes(key) ? (_, s) => calibratedProfile(v, s) : undefined,
    )
    return { key, search, mass: deck.map(() => new Float64Array(n + 1)), sum: 0 }
  })
  for (let k = 0; k < 128; k++) {
    const extra = futureScores(size, levels, rng)
    for (const entry of strategies)
      entry.search.add(extra, false, ({ hands, weight }) => {
        const owner = new Uint8Array(52).fill(n)
        hands.forEach((h, j) => h.forEach((c) => (owner[c] = j)))
        for (const c of unseen) entry.mass[c][owner[c]] += weight
        entry.sum += weight
      })
  }
  const row = { id, winningSeat }
  for (const { key, search, mass, sum } of strategies) {
    let error = 0
    for (const c of unseen) {
      const owner = truth.findIndex((h) => h.includes(c))
      mass[c].forEach((m, j) => (error += (m / sum - Number(j === (owner < 0 ? n : owner))) ** 2))
    }
    row[key] = { location: error / unseen.length, equity: search.results().rows[0].equity }
  }
  rows.push(row)
  appendFileSync(file, JSON.stringify(row) + '\n')
}
for (const [base, key] of [
  ['live', 'profile'],
  ['live', 'replay'],
  ['live', 'both'],
  ['replay', 'both'],
]) {
  const d = rows.map((r) => r[key].location - r[base].location)
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length
  const delta = mean(d)
  const margin = 1.96 * Math.sqrt(mean(d.map((v) => (v - delta) ** 2)) / (rows.length - 1))
  console.log(
    JSON.stringify({
      base,
      key,
      baseline: mean(rows.map((r) => r[base].location)),
      delta,
      margin,
      winner: measure(
        rows.map((r) => ({ ...r, equity: r[base].equity })),
        (r) => r[key].equity,
      ),
    }),
  )
}
