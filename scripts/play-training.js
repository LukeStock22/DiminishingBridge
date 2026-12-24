import { deal, leader, legal, winner, points } from '../public/rules.js'
import { chooseCard, observations, observe, estimateCall, finish, seeded } from '../public/strategy.js'
import { learnedCall } from '../public/bidding.js'
import { cardInputs, neuralPlay } from '../public/card-policy.js'
import { evaluate } from '../public/features.js'

// New features start with zero influence. Added neurons start with random
// incoming weights and zero output weights so they can learn independently.
export function expandWeights(parent, inputs, width, rng) {
  const oldInputs = parent.inputs ?? 32,
    oldWidth = parent.width ?? 16
  if (oldInputs > inputs || oldWidth > width || parent.weights.length !== (oldInputs + 1) * oldWidth + 1)
    throw Error('Incompatible card network')
  const result = new Float64Array((inputs + 1) * width + 1)
  for (let i = 0; i < width; i++) {
    if (i < oldWidth) {
      result.set(parent.weights.slice(i * oldInputs, (i + 1) * oldInputs), i * inputs)
      result[width * inputs + i] = parent.weights[oldWidth * oldInputs + i]
    } else for (let j = 0; j < inputs; j++) result[i * inputs + j] = rng() * 0.3 - 0.15
  }
  result[result.length - 1] = parent.weights.at(-1)
  return result
}

export function trainCards(
  samples,
  seed = 8127521,
  parent = null,
  archive = [],
  { inputs = 32, width = 16 } = {},
) {
  const rng = seeded(seed)
  const pick = (n) => Math.floor(rng() * n)
  const stride = 2 * inputs + 1
  const data = new Float32Array(stride * samples)
  let n = 0,
    deals = 0
  while (n < samples) {
    const count = parent ? 3 + pick(8) : 2 + pick(9),
      size = 2 + pick(Math.floor(52 / count) - 1)
    const hands = deal(count, size, rng)
    const levels = hands.map(() => (rng() < 0.15 ? 'Easy' : 'Medium'))
    // A frozen lineup keeps both continuations on the same policies.
    const lineup = parent
      ? hands.map(() => (rng() < 0.75 || !archive.length ? parent : archive[pick(archive.length)]))
      : null
    const calls = hands.map((h) => (rng() < 0.5 ? estimateCall(h, count) : learnedCall(h, count)))
    const won = hands.map(() => 0),
      info = observations(count)
    let seat = leader(calls, rng),
      pile = []
    deals++
    while (hands[seat].length > 1 && n < samples) {
      const hand = hands[seat],
        ctx = { calls, won, info, seat }
      const play = lineup
        ? neuralPlay(hand, pile, ctx, lineup[seat])
        : chooseCard(hand, pile, calls[seat] - won[seat], count, rng, levels[seat] === 'Easy', ctx)
      const options = legal(hand, pile)
      if (options.length > 1 && rng() < 0.3) {
        const alternatives = options.filter((c) => c !== play)
        const other = alternatives[pick(alternatives.length)]
        const seed = pick(2 ** 32)
        const encode = cardInputs(hand, pile, ctx, inputs)
        function target(card) {
          const copy = hands.map((h) => [...h])
          copy[seat].splice(hand.indexOf(card), 1)
          const seen = { seen: info.seen.slice(), led: info.led.slice(), voids: info.voids.slice() }
          observe(seen, seat, card, pile[0]?.card ?? card, !pile.length)
          const final = finish(
            copy,
            calls,
            [...won],
            (seat + 1) % count,
            [...pile, { seat, card }],
            seeded(seed),
            levels,
            seen,
            undefined,
            lineup ? { lineup } : undefined,
          )
          const scores = final.map((w, i) => points(calls[i], w))
          return (
            (scores[seat] - (0.35 * (scores.reduce((a, b) => a + b) - scores[seat])) / (count - 1)) / 10
          )
        }
        const a = encode(play),
          b = encode(other)
        if (a.length !== inputs) throw Error('Card feature count changed')
        data.set(a, n * stride)
        data.set(b, n * stride + inputs)
        data[n * stride + 2 * inputs] = target(play) - target(other)
        n++
        if (n % 100000 === 0) console.log('Training pairs', n)
      }
      const taken = lineup && options.length > 1 && rng() < 0.08 ? options[pick(options.length)] : play
      observe(info, seat, taken, pile[0]?.card ?? taken, !pile.length)
      hand.splice(hand.indexOf(taken), 1)
      pile.push({ seat, card: taken })
      if (pile.length === count) {
        seat = winner(pile).seat
        won[seat]++
        pile = []
      } else seat = (seat + 1) % count
    }
  }
  const offset = inputs * width
  const weights = parent
    ? expandWeights(parent, inputs, width, rng)
    : Float64Array.from({ length: offset + width + 1 }, () => rng() * 0.3 - 0.15)
  const blank = () => new Float64Array(weights.length)
  const grad = blank(),
    m = blank(),
    v = blank()
  const ha = new Float64Array(width),
    hb = new Float64Array(width)
  let step = 0
  for (let epoch = 0; epoch < 4; epoch++) {
    let loss = 0
    for (let j = 0; j < samples; j++) {
      const start = j * stride
      const a = data.subarray(start, start + inputs),
        b = data.subarray(start + inputs, start + 2 * inputs)
      const error = evaluate(weights, a, ha) - evaluate(weights, b, hb) - data[start + 2 * inputs]
      loss += error * error
      for (let i = 0; i < width; i++) {
        const scale = error * weights[offset + i]
        const da = scale * (1 - ha[i] ** 2),
          db = scale * (1 - hb[i] ** 2)
        for (let k = 0; k < inputs; k++) grad[i * inputs + k] += da * a[k] - db * b[k]
        grad[offset + i] += error * (ha[i] - hb[i])
      }
      if ((j + 1) % 128 === 0 || j + 1 === samples) {
        step++
        const rate =
          ((parent ? 0.0007 : 0.003) * Math.sqrt(1 - 0.999 ** step)) /
          (1 - 0.9 ** step) /
          (1 + epoch * 0.35)
        for (let k = 0; k < weights.length; k++) {
          const g = grad[k] / (1 + (j % 128))
          m[k] = 0.9 * m[k] + 0.1 * g
          v[k] = 0.999 * v[k] + 0.001 * g * g
          weights[k] -= (rate * m[k]) / (Math.sqrt(v[k]) + 1e-8)
        }
        grad.fill(0)
      }
    }
    console.log({ epoch, loss: loss / samples })
  }
  return { inputs, width, samples, deals, weights: Array.from(weights, (w) => +w.toFixed(8)) }
}
