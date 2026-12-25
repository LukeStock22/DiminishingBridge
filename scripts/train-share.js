import { signals, share, inputNames } from '../public/dynamic-share.js'
import { measure } from './check-joint.js'
import { validationShare, displayShares, fitShare, mixedChance } from './table-evidence.js'
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { seeded } from '../public/model.js'
import { playGame } from './value-games.js'
import assert from 'node:assert/strict'

const json = (f) => JSON.parse(readFileSync(f, 'utf8'))
const modelFile = 'experiments/dynamic-model.json'
const load = (i) => json('experiments/dynamic/' + i + '.json')
const budgets = [32, 96, 384]
const sample = (r, trials) => ({ ...r, ...r.snapshots[trials], trials })
const dynamic = (r, w) => displayShares(r.equity, r.second, share(r, w))
const dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0)
// Regularized least squares for the vector outcome y-s = (v-s) * (x dot weights).
// Solve by cyclic coordinate descent on the small normal equations.
function fit(rows, lambda) {
  const k = inputNames.length
  const gram = Array.from({ length: k }, () => new Float64Array(k)),
    rhs = new Float64Array(k)
  for (const { x, d2, dy, weight } of rows) {
    for (let j = 0; j < k; j++) {
      rhs[j] += weight * x[j] * dy
      for (let l = 0; l < k; l++) gram[j][l] += weight * x[j] * x[l] * d2
    }
  }
  const w = Array(k).fill(0)
  const penalty = gram[0][0] * lambda
  for (let step = 0; step < 2000; step++) {
    let largest = 0
    for (let j = 0; j < k; j++) {
      const old = w[j]
      w[j] = (rhs[j] - dot(gram[j], w) + gram[j][j] * old) / (gram[j][j] + (j ? penalty : 0))
      largest = Math.max(largest, Math.abs(old - w[j]))
    }
    if (largest < 1e-10) break
  }
  return w
}
function trainingRow(row, weight) {
  const d = row.second.map((v, i) => v - row.equity[i])
  const dy = d[row.winningSeat] - dot(row.equity, d)
  return { x: signals(row), weight, dy, d2: dot(d, d), fold: row.id % 5 }
}
if (process.argv[2] === 'fit') {
  const data = []
  for (const [name, trials] of [
    ['check', 192],
    ['confirm', 384],
  ]) {
    for (let i = 0; i < 4; i++) {
      const lines = readFileSync('experiments/value-v2-' + name + '-' + i + '.jsonl', 'utf8')
        .trim()
        .split('\n')
      for (const line of lines) {
        const r = JSON.parse(line)
        const rng = seeded(Math.imul(r.id, 298813) + 15233)
        const size = 2 + Math.floor(rng() * (Math.floor(52 / r.equity.length) - 1))
        data.push(trainingRow({ ...r, size, trials }, 1))
      }
    }
  }
  assert.equal(data.length, 7200)
  const games = Array.from({ length: 1600 }, (_, i) => load(i))
  const constants = {}
  for (const t of budgets) {
    const rows = games.map((r) => sample(r, t))
    constants[t] = fitShare(rows)
    for (const r of rows) data.push(trainingRow(r, 1 / 3))
  }
  const losses = []
  for (const lambda of [0.001, 0.003, 0.01, 0.03, 0.1, 0.3, 1]) {
    let total = 0
    for (let fold = 0; fold < 5; fold++) {
      const w = fit(
        data.filter((r) => r.fold !== fold),
        lambda,
      )
      for (const { x, d2, dy, weight } of data.filter((r) => r.fold === fold)) {
        const alpha = Math.min(1, Math.max(0, dot(x, w)))
        total += weight * (alpha * alpha * d2 - 2 * alpha * dy)
      }
    }
    losses.push({ lambda, delta: total / 8800 })
  }
  const best = losses.sort((a, b) => a.delta - b.delta)[0]
  const model = { weights: fit(data, best.lambda), constants, losses }
  writeFileSync(modelFile, JSON.stringify(model, null, 2) + '\n')
  console.log(model)
} else {
  const { weights, constants } = json(existsSync(modelFile) ? modelFile : 'research/dynamic-model.json')
  function report(rows, t, group) {
    const fixed = (r) => displayShares(r.equity, r.second, validationShare)
    const avg = rows.reduce((s, r) => s + share(r, weights), 0) / rows.length
    const methods = { simulation: (r) => r.equity, fixed, value: (r) => r.second }
    if (constants[t]) methods.budget = (r) => displayShares(r.equity, r.second, constants[t])
    for (const [key, f] of Object.entries(methods)) {
      const comparison = rows.map((r) => ({ ...r, forecast: dynamic(r, weights), equity: f(r) }))
      console.log(JSON.stringify({ group, t, key, avg, ...measure(comparison, (r) => r.forecast) }))
    }
  }
  if (process.argv[2] === 'high') {
    const counts = json('research/table-counts.json')
    const rows = []
    for (let i = 0; existsSync('experiments/high-budget/' + i + '.json'); i++) {
      const g = json('experiments/high-budget/' + i + '.json')
      let p
      const winner = playGame(
        g.id,
        null,
        (v) => {
          if (v.size === g.size && v.phase === 'call') p = mixedChance(v.profiles, counts)
        },
        g.balanced,
      )
      assert.equal(winner, g.winningSeat)
      rows.push({ ...g, p, ...g.snapshots[100000], second: g.snapshots[100000].value, trials: 100000 })
    }
    rows.length -= rows.length % 16
    if (rows.length) report(rows, 100000, 'exploratory')
    if (rows.length > 128) report(rows.slice(128), 100000, 'prospective')
  } else {
    const confirm = process.argv[2] === 'confirm'
    const games = confirm
      ? Array.from({ length: 8192 }, (_, i) => json('experiments/dynamic-confirm/' + i + '.json'))
      : Array.from({ length: 3200 }, (_, i) => load(i + 1600))
    for (const t of confirm ? [...budgets, 1024] : budgets) {
      const rows = games.map((r) => sample(r, t))
      for (const group of ['all', 'balanced', 'mixed', 'bid', 'play'])
        report(
          rows.filter(
            (r) =>
              group === 'all' ||
              (group === 'balanced'
                ? r.balanced
                : group === 'mixed'
                  ? !r.balanced
                  : group === 'bid'
                    ? r.bid
                    : !r.bid),
          ),
          t,
          group,
        )
    }
  }
}
