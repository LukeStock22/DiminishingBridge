import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { cardInputs } from '../public/card-policy.js'
import { bidOptions } from '../public/cpu-bidding.js'
import { createSearch, futureScores, sampler, seeded } from '../public/model.js'
import { style } from '../public/opponents.js'
import { legal } from '../public/rules.js'
import { estimateCall, observations } from '../public/strategy.js'
import { replay } from './confirm-odds.js'
import { bidVector, outputs } from './next-studies.js'
import { network, brier, loss } from './observed-net.js'
import { predict } from './validate-models.js'

const previous = JSON.parse(
  readFileSync(new URL('../research/next-v1/strategic-weights.json', import.meta.url)),
)
const opponents = ['Medium', 'Learned', 'NoisyMedium', 'Easy']
const sum = (xs) => xs.reduce((a, b) => a + b, 0)

export function alternatives(v, ref) {
  const set = new Set([ref - 1, ref + 1, ref - 2, ref + 2, estimateCall(v.hand, v.calls.length)])
  return [...set].filter((c) => c !== ref && c >= 0 && c <= v.size)
}
function inputs(v, c, ref) {
  const x = bidVector(v, c, ref)
  const options = bidOptions(v.hand, v.calls.length)
  const base = options.find((o) => o.call === ref),
    alt = options.find((o) => o.call === c)
  return [
    ...x,
    ...outputs(previous, x),
    +!!alt,
    alt ? alt.exact - base.exact : 0,
    alt ? (alt.score - base.score) / 10 : 0,
  ]
}

// Pair the same unobserved cards, tie draws and future scores for every legal call.
export function counterfactual(v, seed, trials) {
  assert(!v.known && v.phase === 'call' && v.calls.every((c) => c === null))
  const seats = v.calls.map(() => null),
    rng = seeded(seed ^ 824981)
  const s = createSearch(v, seats, seeded(seed ^ 842713))
  for (let t = 0; t < trials; t++) s.add(futureScores(v.size, seats, rng))
  return s.results().rows.map((r) => {
    const total = v.size + 10 * sum(r.hits)
    return {
      c: r.action,
      score: [r.exact, r.score / 10, (r.score - (total - r.score) / (seats.length - 1)) / 10, r.win],
    }
  })
}
function delta(a, b) {
  return a.map((x, i) => x - b[i])
}
function payoff(g, round) {
  const r = g.results[round - 1],
    p = r.earned[0]
  return [
    +(r.calls[0] === r.won[0]),
    p / 10,
    (p - (sum(r.earned) - p) / (g.scores.length - 1)) / 10,
    +(g.finalists[0] === 0),
  ]
}

export function bids(state, n, seed, rate, i, heads, trials, constrained = false) {
  const rng = seeded(seed ^ 725123),
    size = 1 + Math.floor(rng() * Math.floor(52 / n))
  const rival = opponents[Math.floor(i / (heads ? 1 : 4)) % 4]
  const levels = Array.from({ length: n }, (_, j) =>
    j === 0 ? 'Learned' : j === 1 ? rival : opponents[Math.floor(rng() * 4)],
  )
  let v, ref
  const play = (call) =>
    replay(n, seed, levels, null, (view, a) => {
      if (view.me !== 0 || view.size !== size) return a
      v ??= view
      ref ??= a
      return call ?? a
    })
  const baseGame = play(),
    base = payoff(baseGame, v.round)
  const options = alternatives(v, ref)
  if (rate) {
    if (heads) {
      const c = options[Math.floor(rng() * options.length)]
      outputs(state, inputs(v, c, ref), rate * 0.2, delta(payoff(play(c), v.round), base))
    } else {
      const rows = counterfactual(v, seed, trials),
        baseline = rows.find((r) => r.c === ref).score
      const offset = Math.floor(rng() * options.length)
      for (let k = 0; k < options.length; k++) {
        const c = options[(k + offset) % options.length]
        outputs(
          state,
          inputs(v, c, ref),
          rate * 0.12,
          delta(rows.find((r) => r.c === c).score, baseline),
        )
      }
    }
    return {}
  }
  const predictions = options.map((c) => ({
    c,
    score: outputs(state, inputs(v, c, ref)),
    old: outputs(previous, bidVector(v, c, ref)),
  }))
  const objective = heads ? 1 : 3
  const cache = new Map([[ref, base]])
  const row = {
    strata: [rival, size <= 3 ? 'late' : 'early'],
    basePoints: 10 * base[1],
    baseWin: base[3],
  }
  for (const old of constrained ? [false] : [false, true]) {
    let call = ref,
      best = old ? 0 : heads ? 0.005 : 0.002
    for (const item of predictions) {
      const pred = old ? item.old : item.score
      if (constrained && pred[0] < 0) continue
      if (!old && !heads && pred[1] < -0.01) continue
      if (pred[objective] > best) {
        call = item.c
        best = pred[objective]
      }
    }
    if (!cache.has(call)) cache.set(call, payoff(play(call), v.round))
    const [hit, points, margin, win] = delta(cache.get(call), base)
    const metrics = {
      changed: +(call !== ref),
      hitDelta: hit,
      pointsDelta: points * 10,
      marginDelta: margin * 10,
      winDelta: win,
    }
    for (const [k, x] of Object.entries(metrics)) row[(old ? 'previous_' : '') + k] = x
  }
  return row
}

// Only the acting player's own cards and public history enter the conditional
// policy. At prediction time the observer integrates over sampled hands.
export function policy(state, hand, pile, ctx, profile, rate = 0, action) {
  const options = legal(hand, pile)
  if (options.length === 1) return { options, p: [1] }
  const encode = cardInputs(hand, pile, ctx, 44)
  const { strong, shift, ruff, push } = style(profile)
  const history = profile ? [strong, shift, ruff, push, profile.exact / (1 + profile.rounds)] : []
  const xs = options.map((c) => [...encode(c), ...history])
  const target = rate ? options.indexOf(action) : 0
  assert(target >= 0)
  const p = network(
    state,
    profile ? 'history' : 'plain',
    ctx.calls.length,
    'shared',
    xs[0].length,
  )(
    xs,
    options.map(() => 0),
    rate,
    target,
  )
  return { options, p }
}
function context(v) {
  return {
    seat: v.me,
    calls: v.calls,
    won: v.won,
    info: observations(v.calls.length, [...v.played, ...v.trick]),
  }
}
function trainAction(state, v, a, rate) {
  for (const profile of [null, v.profiles[v.me]])
    policy(state, v.hand, v.trick, context(v), profile, rate, a)
}
export function marginal(state, v, seat, seed, draws) {
  assert(!v.known && seat !== v.me && seat === v.turn)
  const draw = sampler(v),
    rng = seeded(seed ^ 978501),
    ctx = { ...context(v), seat }
  const arrays = [Array(52).fill(0), Array(52).fill(0)]
  for (let t = 0; t < draws; t++) {
    const h = draw(rng)[seat]
    arrays.forEach((probs, k) => {
      const { options, p } = policy(state, h, v.trick, ctx, k ? v.profiles[seat] : null)
      options.forEach((c, j) => (probs[c] += p[j] / draws))
    })
  }
  return arrays
}
function actions(state, n, seed, rate, i, budget) {
  const rng = seeded(seed ^ 821519),
    size = 2 + Math.floor(rng() * (Math.floor(52 / n) - 1))
  const turn = Math.floor(rng() * (size - 1)),
    type = opponents[Math.floor(i / 4) % 4]
  const levels = Array.from({ length: n }, (_, j) => (j === 1 ? type : opponents[Math.floor(rng() * 4)]))
  let root, move, actual
  const g = replay(n, seed, levels, (v, a) => {
    if (v.phase !== 'play' || v.size !== size) return
    if (rate) {
      if (v.me !== 0) trainAction(state, v, a, rate * 0.4)
      return
    }
    if (v.played.length !== turn * n) return
    if (v.me === 0) {
      root = v
      move = a
    }
    if (v.me === 1) actual = a
  })
  if (rate) return {}
  // Reconstruct the observer's view immediately before the target card.
  const record = g.history.find(
    ({ before: b }) =>
      b.phase === 'play' && b.size === size && b.turn === 1 && b.played.length === turn * n,
  )
  const { known, ...publicFields } = record.before
  const publicView = { ...publicFields, me: 0, hand: known[0] }
  const [plain, personal] = marginal(state, publicView, 1, seed, budget ?? 128)
  const random = seeded(seed ^ 761325)
  const sample = (hand, pile, ctx) => {
    if (!ctx.seat) return
    const { options, p } = policy(state, hand, pile, ctx, root.profiles[ctx.seat])
    let u = random()
    for (let j = 0; j < p.length; j++) if ((u -= p[j]) <= 0) return options[j]
    return options.at(-1)
  }
  const ref = predict(root, move, seed, budget ?? 384, [])
  const alt = predict(root, move, seed, budget ?? 384, [], sample)
  const r = g.results[root.round - 1],
    hit = +(r.won[0] === r.calls[0])
  return {
    strata: [type],
    plainLoss: loss(plain, actual),
    logDelta: loss(personal, actual) - loss(plain, actual),
    cardDelta: brier(personal, actual) - brier(plain, actual),
    exactDelta: (alt.exact - hit) ** 2 - (ref.exact - hit) ** 2,
    winnerDelta: brier(alt.live, g.finalists[0]) - brier(ref.live, g.finalists[0]),
  }
}
export function training(task, budget) {
  assert(['actions', 'heads', 'calls'].includes(task))
  return {
    seats: (i) => (task === 'heads' ? 2 : 3 + (i % 4)),
    step: (state, n, seed, rate, i) =>
      task === 'actions'
        ? actions(state, n, seed, rate, i, budget)
        : bids(state, n, seed, rate, i, task === 'heads', budget ?? 32),
  }
}
