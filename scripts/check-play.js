import { deal, leader, points, winner } from '../public/rules.js'
import { seeded, chooseCard, observations, observe, estimateCall } from '../public/strategy.js'
import { learnedCall } from '../public/bidding.js'
import { neuralPlay } from '../public/card-policy.js'
const model = (
  await import(
    process.argv.includes('--candidate') ? './play-candidate.js' : '../public/play-weights.js'
  )
).default
const rng = seeded(8160925)
const rounds = Number(process.argv[2] ?? 20000)
for (const count of [2, 3, 4, 5, 6, 7, 8, 9, 10]) {
  let total = 0,
    sq = 0,
    hits = 0,
    base = 0,
    delta = 0
  for (let j = 0; j < rounds; j++) {
    const size = 2 + Math.floor(rng() * (Math.floor(52 / count) - 1))
    const initial = deal(count, size, rng)
    const calls = initial.map((h, i) => (i === 0 ? learnedCall(h, count) : estimateCall(h, count)))
    const lead = leader(calls, rng)
    const seed = Math.floor(rng() * 2 ** 32)
    function play(useNet) {
      const hands = initial.map((h) => [...h]),
        won = calls.map(() => 0),
        info = observations(count)
      let seat = lead
      for (let t = 0; t < size; t++) {
        const pile = []
        for (let i = 0; i < count; i++) {
          const hand = hands[seat],
            ctx = { seat, calls, won, info }
          const random = seeded(seed + Math.imul(1526371, t * count + seat))
          const card =
            useNet && seat === 0
              ? neuralPlay(hand, pile, ctx, model)
              : chooseCard(hand, pile, calls[seat] - won[seat], count, random, false, ctx)
          observe(info, seat, card, pile[0]?.card ?? card, !pile.length)
          hand.splice(hand.indexOf(card), 1)
          pile.push({ seat, card })
          seat = (seat + 1) % count
        }
        seat = winner(pile).seat
        won[seat]++
      }
      return won
    }
    const a = play(false),
      b = play(true)
    const gain = points(calls[0], b[0]) - points(calls[0], a[0])
    total += gain
    sq += gain ** 2
    hits += Number(b[0] === calls[0])
    base += Number(a[0] === calls[0])
    delta +=
      b
        .slice(1)
        .reduce((sum, w, i) => sum + points(calls[i + 1], w) - points(calls[i + 1], a[i + 1]), 0) /
      (count - 1)
  }
  console.log({
    count,
    rounds,
    base: base / rounds,
    neural: hits / rounds,
    pointGain: total / rounds,
    margin: 1.96 * Math.sqrt((sq - total ** 2 / rounds) / (rounds * (rounds - 1))),
    rivalGain: delta / rounds,
  })
}
