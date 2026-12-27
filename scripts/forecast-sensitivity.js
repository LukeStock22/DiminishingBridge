// Paired resampling keeps the same complete games for both estimates.
// Preserve each of the 16 seat count, roster and decision combinations.
import { seeded } from '../public/model.js'
import assert from 'node:assert/strict'

export function sensitivity(rows, draws = 10000) {
  assert(rows.length >= 16 && rows.length % 16 === 0)
  const n = rows.length
  const random = seeded(29731051)
  const keys = ['live', 'refit']
  const actor = keys.map((key) => rows.map((r) => (r[key][0] - Number(r.winningSeat === 0)) ** 2))
  const mean = (a) => a.reduce((s, x) => s + x, 0) / n
  const delta = mean(actor[1]) - mean(actor[0])
  const variance = mean(actor[1].map((a, i) => (a - actor[0][i] - delta) ** 2))
  function gaps(bins, bootstrap) {
    const errors = keys.map((key) =>
      rows.map((r) => {
        const row = new Float64Array(bins)
        r[key].forEach((p, i) => {
          row[Math.min(bins - 1, Math.floor(p * bins))] +=
            (p - Number(i === r.winningSeat)) / r[key].length
        })
        return row
      }),
    )
    const indices = Array.from({ length: n }, (_, i) => i)
    function calculate(group) {
      const sums = new Float64Array(bins)
      for (const i of indices) for (let j = 0; j < bins; j++) sums[j] += group[i][j]
      return (sums.reduce((s, v) => s + Math.abs(v), 0) * 100) / n
    }
    const gap = errors.map(calculate)
    if (!bootstrap) return { bins, gap }
    const differences = []
    for (let d = 0; d < draws; d++) {
      for (let i = 0; i < n; i++) indices[i] = (i % 16) + 16 * Math.floor(random() * (n / 16))
      differences.push(calculate(errors[1]) - calculate(errors[0]))
    }
    differences.sort((a, b) => a - b)
    return { bins, gap, range: [0.025, 0.975].map((q) => differences[Math.floor(draws * q)]) }
  }
  return {
    n,
    actorBrier: actor.map(mean),
    delta,
    margin: 1.96 * Math.sqrt(variance / (n - 1)),
    ecePP: [gaps(5), gaps(10, true), gaps(20)],
  }
}
