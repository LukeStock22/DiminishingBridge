import { learnedCall } from '../public/bidding.js'
import { estimateCall, finish, seeded } from '../public/strategy.js'
import { deal, leader, points } from '../public/rules.js'

const rng = seeded(917273)
const countPerSize = Number(process.argv[2] ?? 10000)
for (let count = 2; count <= 10; count++) {
  const levels = Array(count).fill('Medium')
  let delta = 0,
    sq = 0,
    old = 0,
    network = 0,
    baseHits = 0,
    nnHits = 0
  for (let i = 0; i < countPerSize; i++) {
    const size = 1 + Math.floor(rng() * Math.floor(52 / count))
    const hands = deal(count, size, rng)
    const calls = hands.map((h) => estimateCall(h, count))
    const seed = Math.floor(rng() * 4294967296)
    function run(bid) {
      calls[0] = bid
      const random = seeded(seed)
      const w = finish(
        hands.map((h) => [...h]),
        calls,
        levels.map(() => 0),
        leader(calls, random),
        [],
        random,
        levels,
      )
      return points(bid, w[0])
    }
    const a = calls[0],
      b = learnedCall(hands[0], count)
    const p = run(a),
      q = run(b)
    old += p
    network += q
    baseHits += Number(p === 10 + a)
    nnHits += Number(q === 10 + b)
    delta += q - p
    sq += (q - p) ** 2
  }
  const n = countPerSize
  console.log({
    count,
    old: old / n,
    network: network / n,
    baseHits: baseHits / n,
    nnHits: nnHits / n,
    gain: delta / n,
    margin: 1.96 * Math.sqrt((sq - (delta * delta) / n) / (n * (n - 1))),
  })
}
