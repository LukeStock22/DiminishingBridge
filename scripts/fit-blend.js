import { signals, inputNames } from '../public/dynamic-share.js'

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
export function trainingRow(row, weight) {
  const d = row.second.map((v, i) => v - row.equity[i])
  const dy = d[row.winningSeat] - dot(row.equity, d)
  return { x: signals(row), weight, dy, d2: dot(d, d), fold: row.id % 5 }
}
export function fitBlend(data, games) {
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
    losses.push({ lambda, delta: total / games })
  }
  const best = losses.sort((a, b) => a.delta - b.delta)[0]
  return { weights: fit(data, best.lambda), losses }
}
