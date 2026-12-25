import { Worker, isMainThread, workerData, parentPort } from 'node:worker_threads'
import { mkdirSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { deal, leader, points } from '../public/rules.js'
import { finish, estimateCall, seeded } from '../public/strategy.js'
import { learnedCall } from '../public/bidding.js'
import incumbent from '../public/weights.js'
import playModel from '../public/play-weights.js'
import baseline from './baseline.js'
import { features, evaluate, width, candidate } from '../public/features.js'

const inputs = candidate(features([1], 2, 2), 0, 0).length
const offset = inputs * width
const length = offset + width + 1
const refresh = isMainThread ? process.argv.includes('--refresh') : workerData.refresh
const deals = isMainThread ? Number(process.argv[2] ?? 1000000) : workerData.deals
if (!Number.isSafeInteger(deals) || deals < 1024) throw Error('Specify at least 1,024 deals.')
const shards = 32

// Only the intervention round supplies a training target. Simulate competing
// bids on that same deal instead of spending most of the budget on other rounds.
function examples(id) {
  const rng = seeded((refresh ? 65109833 : 42233621) + id * 9811)
  const n = Math.floor(((id + 1) * deals) / shards) - Math.floor((id * deals) / shards)
  // Keep the hand features once per deal, followed by the scores of up to seven bids.
  const rows = new Float32Array(n * stride)
  let examples = 0
  for (let g = 0; g < n; g++) {
    const count = 2 + Math.floor(rng() * 9)
    const size = 1 + Math.floor(rng() * Math.floor(52 / count))
    const hands = deal(count, size, rng)
    const levels = hands.map((_, i) => (i !== 0 && rng() < 0.2 ? 'Easy' : 'Medium'))
    const policy =
      refresh && count >= 3
        ? {
            styles: levels.map(() => null),
            strong: levels.map((level, i) => i === 0 || (level !== 'Easy' && rng() < 0.5)),
          }
        : undefined
    const calls = hands.map((hand, i) => {
      const guess = estimateCall(hand, count)
      if (!i) return guess
      if (levels[i] === 'Easy') return Math.min(size, Math.max(0, guess + Math.floor(rng() * 3) - 1))
      if (refresh) return policy?.strong[i] ? learnedCall(hand, count) : guess
      return rng() < 0.4 ? learnedCall(hand, count, baseline) : guess
    })
    const seed = Math.floor(rng() * 2 ** 32)
    const guess = calls[0]
    const start = g * stride
    rows.set(features(hands[0], count, 2), start)
    const index = start + attributes
    rows[index] = guess
    rows[index + 1] = size
    for (let call = Math.max(0, guess - 3); call <= Math.min(size, guess + 3); call++) {
      const random = seeded(seed)
      calls[0] = call
      const won = finish(
        hands.map((h) => [...h]),
        calls,
        hands.map(() => 0),
        leader(calls, random),
        [],
        random,
        policy ? levels.map((level, i) => (policy.strong[i] ? 'Hard' : level)) : levels,
        undefined,
        undefined,
        policy,
      )
      rows[index + 2 + call - guess + 3] = (points(call, won[0]) - call) / 10
      examples++
    }
  }
  return { buffer: rows, examples }
}
const attributes = features([1], 2, 2).length
const stride = attributes + 9
if (!isMainThread) {
  const result = examples(workerData.id)
  parentPort.postMessage(result, [result.buffer.buffer])
} else {
  const workers = Math.min(6, availableParallelism())
  let next = 0,
    exampleCount = 0
  const batches = []
  async function run() {
    while (next < shards) {
      const id = next++
      const data = await new Promise((resolve, reject) => {
        const worker = new Worker(new URL(import.meta.url), { workerData: { id, deals, refresh } })
        worker.on('message', resolve)
        worker.on('error', reject)
      })
      batches[id] = data.buffer
      exampleCount += data.examples
      console.log('Completed shard', id + 1, 'of', shards)
    }
  }
  await Promise.all(Array.from({ length: workers }, run))
  const rng = seeded(173)
  const weights = refresh
    ? Float64Array.from(incumbent.weights)
    : Float64Array.from({ length }, () => rng() * 0.4 - 0.2)
  const hidden = new Float64Array(width)
  const grad = new Float64Array(length),
    m = new Float64Array(length),
    v = new Float64Array(length)
  let step = 0
  for (let epoch = 0; epoch < 4; epoch++) {
    let loss = 0,
      n = 0
    for (const batch of batches) {
      for (let start = 0; start < batch.length; start += stride) {
        const base = batch.subarray(start, start + attributes)
        const guess = batch[start + attributes],
          size = batch[start + attributes + 1]
        for (let call = Math.max(0, guess - 3); call <= Math.min(size, guess + 3); call++) {
          const x = candidate(base, call, guess)
          const error = evaluate(weights, x, hidden) - batch[start + attributes + 2 + call - guess + 3]
          loss += error * error
          for (let i = 0; i < width; i++) {
            const back = error * weights[offset + i] * (1 - hidden[i] * hidden[i])
            for (let j = 0; j < inputs; j++) grad[i * inputs + j] += back * x[j]
            grad[offset + i] += error * hidden[i]
          }
          grad[length - 1] += error
          if (++n % 256 === 0) {
            step++
            const rate =
              ((refresh ? 0.0005 : 0.003) * Math.sqrt(1 - 0.999 ** step)) /
              (1 - 0.9 ** step) /
              (1 + epoch * 0.5)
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
    }
    grad.fill(0)
    console.log('epoch', epoch + 1, 'MSE', loss / n)
  }
  console.log({ deals, exampleCount })
  const model = { version: 2, deals, exampleCount, weights: Array.from(weights, (w) => +w.toFixed(8)) }
  if (refresh) {
    mkdirSync('experiments', { recursive: true })
    writeFileSync(
      'experiments/bid-refresh-' + deals + '.json',
      JSON.stringify({
        ...model,
        cardGeneration: playModel.generation,
        seed: 65109833,
      }),
    )
  } else
    writeFileSync(
      new URL('./candidate.js', import.meta.url),
      '// Generated by scripts/train.js\nexport default ' + JSON.stringify(model) + '\n',
    )
}
