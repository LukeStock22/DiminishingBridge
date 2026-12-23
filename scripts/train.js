import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'
import { writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { deal, leader, points } from '../public/rules.js'
import { finish, estimateCall, seeded } from '../public/strategy.js'
import { features, evaluate, width, candidate } from '../public/features.js'

const inputs = candidate(features([1], 2), 0, 0).length
const offset = inputs * width
const length = offset + width + 1
const games = Number(process.argv[2] ?? 2000000)
const shards = 32

// Record one randomized intervention per complete self-play game, without
// retaining a database of every deal. Each shard uses an independent seed.
function examples(id) {
  const rng = seeded(131913 + id * 9139)
  const n = Math.floor(((id + 1) * games) / shards) - Math.floor((id * games) / shards)
  const buffer = new Float32Array(n * (inputs + 1))
  let index = 0,
    rounds = 0,
    playoffs = 0
  for (let g = 0; g < n; g++) {
    const count = 2 + Math.floor(rng() * 9)
    const levels = Array.from({ length: count }, () => (rng() < 0.25 ? 'Easy' : 'Medium'))
    const max = Math.floor(52 / count)
    const sample = 1 + Math.floor(rng() * max)
    let scores = levels.map(() => 0)
    for (let size = max; size > 0; size--) {
      const hands = deal(count, size, rng)
      const calls = hands.map((h, i) =>
        Math.min(
          size,
          Math.max(0, estimateCall(h, count) + (levels[i] === 'Easy' ? Math.floor(rng() * 3) - 1 : 0)),
        ),
      )
      if (size === sample) {
        const baseline = estimateCall(hands[0], count)
        calls[0] = Math.min(size, Math.max(0, baseline + Math.floor(rng() * 7) - 3))
        buffer.set(candidate(features(hands[0], count), calls[0], baseline), index)
        index += inputs
      }
      const won = finish(
        hands,
        calls,
        levels.map(() => 0),
        leader(calls, rng),
        [],
        rng,
        levels,
      )
      for (let i = 0; i < count; i++) scores[i] += points(calls[i], won[i])
      if (size === sample) buffer[index++] = (points(calls[0], won[0]) - calls[0]) / 10
      rounds++
    }
    let high = Math.max(...scores)
    let tied = scores.filter((s) => s === high)
    while (tied.length > 1) {
      const hands = deal(tied.length, 1, rng)
      const calls = hands.map((h) => estimateCall(h, tied.length))
      const won = finish(
        hands,
        calls,
        tied.map(() => 0),
        leader(calls, rng),
        [],
        rng,
        tied,
      )
      const earned = calls.map((c, i) => points(c, won[i]))
      high = Math.max(...earned)
      tied = earned.filter((x) => x === high)
      playoffs++
    }
  }
  return { buffer, rounds, playoffs }
}
if (!isMainThread) {
  const result = examples(workerData)
  parentPort.postMessage(result, [result.buffer.buffer])
} else {
  const workers = Math.min(6, availableParallelism())
  let next = 0,
    rounds = 0,
    playoffs = 0
  const batches = []
  async function run() {
    while (next < shards) {
      const id = next++
      const data = await new Promise((resolve, reject) => {
        const worker = new Worker(new URL(import.meta.url), { workerData: id })
        worker.on('message', resolve)
        worker.on('error', reject)
      })
      batches[id] = data.buffer
      rounds += data.rounds
      playoffs += data.playoffs
      console.log('Completed shard', id + 1, 'of', shards)
    }
  }
  await Promise.all(Array.from({ length: workers }, run))
  const rng = seeded(173)
  const weights = Float64Array.from({ length }, () => rng() * 0.4 - 0.2)
  const hidden = new Float64Array(width)
  const grad = new Float64Array(length),
    m = new Float64Array(length),
    v = new Float64Array(length)
  let step = 0
  for (let epoch = 0; epoch < 4; epoch++) {
    let loss = 0,
      n = 0
    for (const batch of batches) {
      for (let start = 0; start < batch.length; start += inputs + 1) {
        const x = batch.subarray(start, start + inputs)
        const error = evaluate(weights, x, hidden) - batch[start + inputs]
        loss += error * error
        for (let i = 0; i < width; i++) {
          const back = error * weights[offset + i] * (1 - hidden[i] * hidden[i])
          for (let j = 0; j < inputs; j++) grad[i * inputs + j] += back * x[j]
          grad[offset + i] += error * hidden[i]
        }
        grad[length - 1] += error
        if (++n % 256 === 0) {
          step++
          const rate = (0.003 * Math.sqrt(1 - 0.999 ** step)) / (1 - 0.9 ** step) / (1 + epoch * 0.5)
          for (let k = 0; k < length; k++) {
            const d = grad[k] / 256
            m[k] = 0.9 * m[k] + 0.1 * d
            v[k] = 0.999 * v[k] + 0.001 * d * d
            weights[k] -= (rate * m[k]) / (Math.sqrt(v[k]) + 1e-8)
          }
          grad.fill(0)
        }
      }
    }
    grad.fill(0)
    console.log('epoch', epoch + 1, 'MSE', loss / n)
  }
  console.log({ games, rounds, playoffs })
  const model = { games, rounds, playoffs, weights: Array.from(weights, (w) => +w.toFixed(8)) }
  writeFileSync(
    new URL('../public/weights.js', import.meta.url),
    '// Generated by scripts/train.js\nexport default ' + JSON.stringify(model) + '\n',
  )
}
