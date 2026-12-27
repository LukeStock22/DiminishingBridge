import { readFileSync, writeFileSync } from 'node:fs'
import { seeded } from '../public/model.js'
import { predict } from './focus-cards.js'
import assert from 'node:assert/strict'

const root = 'experiments/focus/'
const rng = seeded(495821)
const p = 38
const data = Array.from({ length: p }, () => new Uint16Array(1600000))
const residual = new Float64Array(data[0].length)
let n = 0
for (let i = 0; i < 4; i++) {
  for (const line of readFileSync(root + i + '.jsonl', 'utf8').split('\n')) {
    const [x, y] = JSON.parse(line)
    assert(
      n < data[0].length &&
        x.length === p &&
        x.every((v) => Number.isInteger(v) && v >= 0 && v < 1024) &&
        Math.abs(y) <= 1,
    )
    x.forEach((v, j) => (data[j][n] = v))
    residual[n++] = y
  }
}
// Least squares gradient boosting. Compare parent and child sums of squared
// errors using the counts and residual sums for each integer feature value.
function grow(ids, depth) {
  let sum = 0
  for (const i of ids) sum += residual[i]
  const leaf = (0.16 * sum) / (ids.length + 30)
  if (depth === 0 || ids.length < 300) return leaf
  let gain = 0,
    feature,
    cut
  const hist = new Float64Array(1024),
    counts = new Uint32Array(1024)
  for (let j = 0; j < p; j++) {
    hist.fill(0)
    counts.fill(0)
    const col = data[j]
    for (let k = 0; k < ids.length; k++) {
      const i = ids[k],
        bin = col[i]
      hist[bin] += residual[i]
      counts[bin]++
    }
    let a = 0,
      left = 0
    for (let t = 0; t < 1023; t++) {
      if (!counts[t]) continue
      a += counts[t]
      left += hist[t]
      const b = ids.length - a
      if (a < 150 || b < 150) continue
      const g = left ** 2 / a + (sum - left) ** 2 / b - sum ** 2 / ids.length
      if (g > gain) {
        gain = g
        feature = j
        cut = t
      }
    }
  }
  if (feature === undefined) return leaf
  const a = [],
    b = []
  for (const i of ids) (data[feature][i] <= cut ? a : b).push(i)
  return [feature, cut, grow(a, depth - 1), grow(b, depth - 1)]
}
const trees = []
for (let round = 0; round < 80; round++) {
  const ids = []
  for (let i = 0; i < n; i++) if (rng() < 0.2) ids.push(i)
  const tree = grow(ids, 6)
  trees.push(tree)
  for (let i = 0; i < n; i++) {
    let node = tree
    while (Array.isArray(node)) node = data[node[0]][i] <= node[1] ? node[2] : node[3]
    residual[i] -= node
  }
  if (round % 10 === 9) console.log(n, round + 1)
}
assert(
  Number.isFinite(
    predict(
      trees,
      data.map((col) => col[0]),
    ),
  ),
)
writeFileSync(root + 'trees.json', JSON.stringify({ n, threshold: 0.01, trees }))
