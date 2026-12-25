// Post-processing experiment only. Compare identical forecasts and outcomes
// with and without a regularized log-odds correction fitted on separate games.
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { style } from '../public/opponents.js'

const sigmoid = (x) => 1 / (1 + Math.exp(-x))
const dot = (x, w) => x.reduce((s, v, i) => s + v * w[i], 0)
export function inputs(row, key) {
  const p = Math.min(0.999, Math.max(0.001, row[key]))
  const logit = Math.log(p / (1 - p))
  const [me, ...others] = row.profiles.map((p) => style(p).strong)
  const edge = me - others.reduce((a, b) => a + b, 0) / others.length
  return [1, logit, edge, edge * Math.log(row.size)]
}

export function fit(rows, key) {
  const samples = rows.map((row) => [inputs(row, key), key === 'win' ? row.winner : row.hit])
  const w = [0, 0, 0, 0]
  for (let k = 0; k < 500; k++) {
    const grad = w.map((v) => 5 * v)
    for (const [x, y] of samples) {
      const error = sigmoid(x[1] + dot(x, w)) - y
      x.forEach((v, i) => (grad[i] += error * v))
    }
    w.forEach((v, i) => (w[i] = v - (0.4 * grad[i]) / samples.length))
  }
  return w
}

export function report(rows, key, weights) {
  const n = rows.length
  const bins = [0, 1].map(() => Array(10).fill(0))
  const brier = [0, 0],
    logLoss = [0, 0]
  let sumSq = 0
  for (const row of rows) {
    const y = key === 'win' ? row.winner : row.hit
    const x = inputs(row, key)
    const pair = [row[key], sigmoid(x[1] + dot(x, weights))]
    pair.forEach((p, i) => {
      bins[i][Math.min(9, Math.floor(p * 10))] += (p - y) / n
      brier[i] += (p - y) ** 2 / n
      logLoss[i] -= Math.log(Math.max(1e-6, y ? p : 1 - p)) / n
    })
    sumSq += ((pair[1] - y) ** 2 - (pair[0] - y) ** 2) ** 2
  }
  const delta = brier[1] - brier[0]
  const margin = 1.96 * Math.sqrt(Math.max(0, sumSq / n - delta ** 2) / (n - 1))
  return {
    n,
    brier,
    delta,
    margin,
    logLoss,
    ece: bins.map((b) => b.reduce((s, v) => s + Math.abs(v), 0)),
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const rows = readFileSync(process.argv[2], 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line))
  if (rows.length !== 4096 || rows.some((r, i) => r.id !== i)) throw Error('Expected 4096 ordered games')
  const holdout = process.argv[3]
    ? readFileSync(process.argv[3], 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line))
    : rows.slice(2048)
  if (process.argv[3] && (holdout.length !== 8192 || holdout.some((r, i) => r.id !== 4096 + i)))
    throw Error('Expected 8192 fresh confirmation games')
  for (const key of ['win', 'exact']) {
    const weights = fit(rows.slice(0, 2048), key)
    console.log(key, weights)
    for (const subset of [holdout, holdout.filter((r) => r.atCall), holdout.filter((r) => !r.atCall)])
      console.log(report(subset, key, weights))
  }
}
