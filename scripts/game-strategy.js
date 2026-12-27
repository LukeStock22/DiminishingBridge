import { deal, leader, legal, points, winner } from '../public/rules.js'
import { observations, observe, finish, seeded } from '../public/strategy.js'
import { learnedCall } from '../public/bidding.js'
import { cardInputs, neuralPlay, strategicInputs } from '../public/card-policy.js'
import { evaluate } from '../public/features.js'
import champion from '../public/play-weights.js'
import { expandWeights } from './play-training.js'

export const inputs = strategicInputs + 8
const width = champion.width
const clip = (v) => Math.max(-1, Math.min(1, v / 20))

// Only public scores, calls, trick history and the acting hand enter this encoder.
export function strategicEncoder(hand, pile, ctx, scores, size) {
  const encode = cardInputs(hand, pile, ctx, strategicInputs)
  const { seat, calls, won } = ctx
  const rivals = scores.filter((_, i) => i !== seat)
  const high = Math.max(...rivals)
  const current = pile.length ? winner(pile).seat : -1
  const threat = current >= 0 ? clip(scores[current] - scores[seat]) : 0
  const gap = clip(scores[seat] - high)
  const oneAway = current >= 0 && calls[current] - won[current] === 1
  const onTarget = current >= 0 && calls[current] === won[current]
  return (card) => {
    const x = encode(card)
    const takes = x[22]
    return [
      ...x,
      (size - 1) / (Math.floor(52 / scores.length) - 1),
      gap,
      rivals.filter((v) => v >= scores[seat]).length / rivals.length,
      threat,
      Number(current >= 0 && scores[current] === high),
      gap * takes,
      threat * takes * oneAway,
      threat * (1 - takes) * onTarget,
    ]
  }
}

function choose(hand, pile, ctx, scores, size, weights) {
  const options = legal(hand, pile)
  if (options.length === 1) return options[0]
  const encode = strategicEncoder(hand, pile, ctx, scores, size)
  const hidden = new Float64Array(width)
  let best,
    value = -Infinity
  for (const card of options) {
    const score = evaluate(weights, encode(card), hidden)
    if (score > value || (score === value && card < best)) {
      best = card
      value = score
    }
  }
  return best
}

export function playoff(scores, seed) {
  const random = seeded(seed)
  const top = Math.max(...scores)
  let tied = scores.flatMap((s, i) => (s === top ? [i] : []))
  while (tied.length > 1) {
    const hands = deal(tied.length, 1, random)
    const calls = hands.map((h) => learnedCall(h, tied.length))
    const first = leader(calls, random)
    const pile = hands.map((_, k) => {
      const seat = (first + k) % tied.length
      return { seat, card: hands[seat][0] }
    })
    const won = winner(pile).seat
    const delta = calls.map((bid, i) => points(bid, Number(won === i)))
    const max = Math.max(...delta)
    tied = tied.filter((_, i) => delta[i] === max)
  }
  return tied[0]
}

function branch(hands, pile, ctx, card, lineup, path) {
  const { seat, calls, won, info } = ctx
  const copy = hands.map((h) => h.slice())
  copy[seat].splice(copy[seat].indexOf(card), 1)
  const seen = { seen: info.seen.slice(), led: info.led.slice(), voids: info.voids.slice() }
  observe(seen, seat, card, pile[0]?.card ?? card, !pile.length)
  const final = finish(
    copy,
    calls,
    won.slice(),
    (seat + 1) % hands.length,
    [...pile, { seat, card }],
    undefined,
    [],
    seen,
    undefined,
    { lineup, path },
  )
  return final.map((w, i) => points(calls[i], w))
}

// With frozen score-independent Gen 6 policies, later deals have identical
// outcomes in every training branch. Reuse their points, replay any playoff.
export function game(
  seed, count, candidate = null, collect = null, bank = null, self = null, opponents = null, actor = 0,
) {
  if (opponents && collect) throw Error('Alternate opponents are evaluation-only')
  const rng = seeded(seed)
  const sample = seeded(seed ^ 0x324152)
  const scores = Array(count).fill(0)
  const lineup = scores.map(() => champion)
  const pairs = []
  const snapshots = []
  if (self && (candidate || bank || !collect)) throw Error('Use self-play only for value training')
  if (candidate && collect) throw Error('Training requires frozen continuations')
  for (let size = Math.floor(52 / count); size >= 1; size--) {
    const hands = deal(count, size, rng)
    const calls = hands.map((h) => learnedCall(h, count))
    const won = scores.map(() => 0)
    const info = observations(count)
    let seat = leader(calls, rng)
    let pile = []
    const path = self
      ? {
          choose: (hand, trick, ctx) => choose(hand, trick, ctx, scores, size, self.frozen),
          observe() {},
        }
      : null
    const start = pairs.length
    for (let i = 0; i < size * count; i++) {
      const hand = hands[seat]
      const ctx = { seat, calls, won, info }
      const play = path
        ? path.choose(hand, pile, ctx)
        : candidate && seat === actor
          ? typeof candidate === 'function'
            ? candidate(hand, pile, ctx, scores, size)
            : choose(hand, pile, ctx, scores, size, candidate)
          : opponents && seat !== actor
            ? opponents(hand, pile, ctx, scores, size)
            : neuralPlay(hand, pile, ctx, champion)
      const eligible = bank?.focus ? (bank.accept?.(hand.length) ?? hand.length === 2) : collect && sample() < 0.1
      if (collect && eligible) {
        const other = legal(hand, pile).filter((c) => c !== play)
        if (other.length) {
          const card = other[Math.floor(sample() * other.length)]
          const encode = bank?.focus ? null : strategicEncoder(hand, pile, ctx, scores, size)
          pairs.push({
            seat,
            size,
            a: encode ? encode(play) : bank.focus(hand, pile, ctx, scores, size, play, card),
            b: encode ? encode(card) : card,
            startScores: bank?.neutral ? scores.slice() : undefined,
            delta: branch(hands, pile, ctx, card, lineup, path),
          })
        }
      }
      observe(info, seat, play, pile[0]?.card ?? play, !pile.length)
      hand.splice(hand.indexOf(play), 1)
      pile.push({ seat, card: play })
      if (pile.length === count) {
        seat = winner(pile).seat
        won[seat]++
        pile = []
      } else seat = (seat + 1) % count
    }
    const earned = won.map((w, i) => points(calls[i], w))
    earned.forEach((v, i) => (scores[i] += v))
    if (self) {
      // Both branches play to the same round boundary under the frozen policy.
      const value = self.evaluate(scores, size - 1)
      const even = self.residual && self.evaluate(earned, size - 1)
      for (const { seat, a, b, delta } of pairs) {
        const alt = scores.map((s, i) => s - earned[i] + delta[i])
        let target = value[seat] - self.evaluate(alt, size - 1)[seat]
        if (self.residual) {
          // Teach only the change in preference caused by unequal starting scores.
          const neutral = even[seat] - self.evaluate(delta, size - 1)[seat]
          const original = (x) => evaluate(self.original, x, new Float64Array(width))
          target += original(a) - original(b) - neutral
        }
        // The exact-call payout uniquely identifies a hit for a fixed bid.
        const changesBonus = earned.some(
          (points, i) => i !== seat && (points === calls[i] + 10) !== (delta[i] === calls[i] + 10),
        )
        collect(a, b, target, changesBonus)
      }
      pairs.length = 0
    }
    if (bank) snapshots[size] = scores.slice()
    for (let i = start; i < pairs.length; i++)
      pairs[i].delta = pairs[i].delta.map((v, j) => v - earned[j])
  }
  const tieSeed = Math.floor(rng() * 2 ** 32)
  const first = playoff(scores, tieSeed)
  // Reuse previous training games' later-round scores. Both
  // actions get the same futures and playoff seeds. Never use evaluation games.
  for (const { seat, a, b, delta, size, startScores } of pairs) {
    const alt = playoff(
      scores.map((v, i) => v + delta[i]),
      tieSeed,
    )
    let target = Number(first === seat) - Number(alt === seat)
    // Compare the same two plays with all earlier scores removed.
    function neutral(final, seed) {
      const tied = final.map((s, i) => s - startScores[i])
      return (
        Number(playoff(tied, seed) === seat) -
        Number(
          playoff(
            tied.map((s, i) => s + delta[i]),
            seed,
          ) === seat,
        )
      )
    }
    let even = startScores ? neutral(scores, tieSeed) : 0
    if (bank) {
      for (const past of bank) {
        const base = snapshots[size].map((v, i) => v + past.scores[i] - past.snapshots[size][i])
        const changed = base.map((v, i) => v + delta[i])
        if (startScores) even += neutral(base, past.tieSeed)
        target +=
          Number(playoff(base, past.tieSeed) === seat) - Number(playoff(changed, past.tieSeed) === seat)
      }
      target /= bank.length + 1
    }
    collect(a, b, target, startScores ? even / (bank.length + 1) : undefined)
  }
  if (bank) {
    bank.push({ scores, snapshots, tieSeed })
    if (bank.length > (bank.capacity ?? 15)) bank.shift()
  }
  return first
}

export function initialWeights() {
  return expandWeights(champion, inputs, width)
}

// Fine-tune on differences in actual game victories. Small steps limit drift
// from the champion when most sampled actions yield identical outcomes.
export function trainer(freeze = false) {
  const weights = initialWeights()
  const ha = new Float64Array(width),
    hb = new Float64Array(width)
  const offset = inputs * width
  const stats = { pairs: 0, decisive: 0, squaredError: 0 }
  function learn(a, b, target) {
    const error = evaluate(weights, a, ha) - evaluate(weights, b, hb) - target
    stats.pairs++
    stats.decisive += Number(target !== 0)
    stats.squaredError += error ** 2
    const step = 0.0005 * error
    for (let i = 0; i < width; i++) {
      const gain = step * weights[offset + i]
      const da = gain * (1 - ha[i] ** 2),
        db = gain * (1 - hb[i] ** 2)
      for (let j = freeze ? champion.inputs : 0; j < inputs; j++)
        weights[i * inputs + j] -= da * a[j] - db * b[j]
      if (!freeze) weights[offset + i] -= step * (ha[i] - hb[i])
    }
  }
  return { weights, stats, learn }
}
