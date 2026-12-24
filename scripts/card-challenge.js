import active from '../public/play-weights.js'
import { deal, leader, points } from '../public/rules.js'
import { learnedCall } from '../public/bidding.js'
import { finish, seeded } from '../public/strategy.js'

// Change only one seat. Evaluate on fresh paired deals against a fixed field
// of champion and original policies, holding all calls and the lead constant.
export function challenge(candidate, champion, tests, seed, field = champion) {
  const random = seeded(seed)
  const buckets = Array.from({ length: 11 }, () => ({ n: 0, total: 0, squares: 0, hits: 0, points: 0 }))
  for (let i = 0; i < tests; i++) {
    const count = 3 + (i % 8)
    const size = 2 + Math.floor(random() * (Math.floor(52 / count) - 1))
    const hands = deal(count, size, random)
    const calls = hands.map((h) => learnedCall(h, count))
    const first = leader(calls, random)
    const lineup = hands.map(() => (random() < 0.6 ? field : active))
    const seat = Math.floor(random() * count)
    function play(model) {
      lineup[seat] = model
      const won = finish(
        hands.map((h) => [...h]),
        calls,
        hands.map(() => 0),
        first,
        [],
        random,
        [],
        undefined,
        undefined,
        { lineup },
      )
      const scores = won.map((w, j) => points(calls[j], w))
      const others = scores.reduce((a, b) => a + b, 0) - scores[seat]
      return {
        relative: scores[seat] - others / (count - 1),
        own: scores[seat],
        hit: Number(won[seat] === calls[seat]),
      }
    }
    const a = play(champion),
      b = play(candidate)
    const d = b.relative - a.relative
    for (const bucket of [buckets[0], buckets[count]]) {
      bucket.n++
      bucket.total += d
      bucket.squares += d * d
      bucket.hits += b.hit - a.hit
      bucket.points += b.own - a.own
    }
  }
  function result({ n, total, squares, hits, points }) {
    return {
      n,
      gain: total / n,
      margin: 1.96 * Math.sqrt(Math.max(0, squares - (total * total) / n) / (n * (n - 1))),
      points: points / n,
      hitGain: hits / n,
    }
  }
  return {
    overall: result(buckets[0]),
    bySeats: Object.fromEntries(buckets.slice(3).map((b, i) => [i + 3, result(b)])),
  }
}
