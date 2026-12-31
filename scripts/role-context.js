import { seeded, sampler } from '../public/model.js'
import { cardInputs } from '../public/card-policy.js'
import { legal, suit, beats, winner, rank } from '../public/rules.js'
import { replay } from './confirm-odds.js'
import { styles, varied } from './role-free.js'
import { ctx } from './observed-tasks.js'
import { network, brier, loss } from './observed-net.js'
import assert from 'node:assert/strict'

const pool = ['Medium', 'Learned', 'NoisyMedium', 'Easy', ...styles]
export function situation(v) {
  const need = v.calls[v.me] - v.won[v.me],
    left = v.hand.length
  if (need === 0) return 'protect'
  if (need < 0 || need > left) return 'missed'
  return need === left ? 'must' : 'chase'
}
function signals(v, c) {
  const high = v.trick.length ? winner(v.trick) : null
  const takes = high && beats(c, high.card)
  const deny = takes && v.calls[high.seat] === v.won[high.seat] + 1
  return [+!!takes, +(suit(c) === 3), rank(c) / 14, +!!deny]
}
// Only update after scoring. A successful overtake can be forced.
export function observe(history, v, c) {
  const key = situation(v)
  const h = (history[key] ??= { n: 0, sums: [0, 0, 0, 0] })
  h.n++
  signals(v, c).forEach((x, j) => (h.sums[j] += x))
}
function policy(net, v, history, rate, a) {
  const opts = legal(v.hand, v.trick)
  const h = history?.[situation(v)]
  const encode = cardInputs(v.hand, v.trick, ctx(v), 44)
  const xs = opts.map((c) => {
    const x = encode(c)
    if (!history) return x
    const events = signals(v, c)
    const rates = events.map((_, j) =>
      h ? (h.sums[j] - h.n * [0.3, 0.25, 0.57, 0.1][j]) / (h.n + 6) : 0,
    )
    return [...x, ...rates, ...rates.map((r, j) => r * events[j])]
  })
  return {
    opts,
    p: network(
      net,
      history ? 'conditional' : 'control',
      v.calls.length,
      'shared',
      xs[0].length,
    )(
      xs,
      opts.map(() => 0),
      rate,
      rate ? opts.indexOf(a) : 0,
    ),
  }
}
export function contextStudy(draws = 128) {
  return {
    seats: (i) => 3 + (i % 4),
    step(net, n, seed, rate, i) {
      const rng = seeded(seed ^ 76341),
        size = 2 + Math.floor(rng() * (Math.floor(52 / n) - 1)),
        turn = Math.floor(rng() * (size - 1))
      const type = pool[Math.floor(i / 4) % pool.length]
      const roster = Array.from({ length: n }, (_, j) =>
        j === 1 ? type : pool[Math.floor(rng() * pool.length)],
      )
      const histories = roster.map(() => ({}))
      let history
      const g = replay(
        n,
        seed,
        roster,
        (v, c) => {
          if (v.phase !== 'play' || v.me === 0) return
          const h = histories[v.me]
          if (v.size === size) {
            if (rate && legal(v.hand, v.trick).length > 1) {
              for (const source of [null, h]) policy(net, v, source, rate * 0.4, c)
            }
            if (!rate && v.me === 1 && v.played.length === turn * n) history = structuredClone(h)
          }
          observe(h, v, c)
        },
        null,
        (v, level, random) =>
          varied(v, level === 'Drift' && v.phase === 'play' ? 'Learned' : level, random),
      )
      if (rate) return {}
      const { before, action } = g.history.find(
        ({ before: v }) =>
          v.phase === 'play' && v.size === size && v.turn === 1 && v.played.length === turn * n,
      )
      const { known, ...v } = before
      const draw = sampler({ ...v, me: 0, hand: known[0] })
      const probs = [Array(52).fill(0), Array(52).fill(0)]
      assert(history)
      for (let t = 0; t < draws; t++) {
        const hand = draw(rng)[1]
        for (const k of [0, 1]) {
          const { opts, p } = policy(net, { ...v, hand }, k ? history : null, 0)
          opts.forEach((c, j) => (probs[k][c] += p[j] / draws))
        }
      }
      const [base, alt] = probs
      return {
        strata: [type, situation(v)],
        logDelta: loss(alt, action) - loss(base, action),
        cardDelta: brier(alt, action) - brier(base, action),
        baseLoss: loss(base, action),
      }
    },
  }
}
