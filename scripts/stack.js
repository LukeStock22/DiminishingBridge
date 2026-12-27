import { share, signals } from '../public/dynamic-share.js'
import weights from '../public/dynamic-weights.js'
import { displayShares } from '../public/table-evidence.js'

const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0)
function softmax(z) {
  const m = Math.max(...z)
  const e = z.map((x) => Math.exp(x - m))
  const sum = e.reduce((a, b) => a + b, 0)
  return e.map((x) => x / sum)
}

export function inputs(row) {
  const a = signals(row)
  const b = signals({ ...row, second: row.third })
  const n = row.equity.length
  const gap = row.second.reduce((s, x, i) => s + Math.abs(x - row.third[i]), 0) / 2
  const context = [
    1,
    a[2],
    a[3] - 0.5,
    a[4],
    a[5] - 0.5,
    a[6],
    b[6],
    a[7] - 0.5,
    4 * gap,
    Number(n === 2),
    Number(n > 6),
  ]
  const mix = share(row, weights)
  const baseline = n >= 3 && n <= 6 ? displayShares(row.equity, row.second, mix) : row.equity
  return { context, models: [row.equity, row.second, row.third], baseline }
}

export function ensemble({ context, models }, coefficients) {
  const w = softmax([0, ...coefficients.map((c) => dot(context, c))])
  return { weights: w, odds: models[0].map((_, i) => w.reduce((s, x, k) => s + x * models[k][i], 0)) }
}

// Minimize winner log loss with a softmax gate shared by the whole table.
export function trainGate(games) {
  const coefficients = [1, 2].map(() => games[0].context.map((_, i) => (i === 0 ? 0.5 : 0)))
  for (let step = 0; step < 180; step++) {
    const grad = coefficients.map((c) => c.map(() => 0))
    for (const g of games) {
      const w = softmax([0, ...coefficients.map((c) => dot(g.context, c))])
      const ps = g.models.map((p) => p[g.winningSeat])
      const mass = Math.max(1e-12, dot(w, ps))
      for (let k = 1; k < 3; k++) {
        const factor = w[k] * (ps[k] / mass - 1)
        for (let i = 0; i < g.context.length; i++) grad[k - 1][i] += factor * g.context[i]
      }
    }
    for (let k = 0; k < 2; k++)
      for (let i = 0; i < grad[k].length; i++) {
        coefficients[k][i] +=
          8 * (grad[k][i] / games.length - (i === 0 ? 0.0001 : 0.001) * coefficients[k][i])
      }
  }
  return coefficients
}

// A monotone power transform. Fit inverse temperature by bisection on the
// derivative of log loss. Ratios preserve the order of players.
export function calibrate(p, beta) {
  return softmax(p.map((x) => beta * Math.log(Math.max(x, 1e-9))))
}
export function temperature(rows) {
  let lo = 0.5,
    hi = 2
  const data = rows.map(({ p, winningSeat }) => ({
    x: p.map((v) => Math.log(Math.max(v, 1e-9))),
    winningSeat,
  }))
  for (let k = 0; k < 32; k++) {
    const beta = (lo + hi) / 2
    let slope = 0
    for (const { x, winningSeat } of data)
      slope += dot(x, softmax(x.map((v) => beta * v))) - x[winningSeat]
    if (slope > 0) hi = beta
    else lo = beta
  }
  return (lo + hi) / 2
}
