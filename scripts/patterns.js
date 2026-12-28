import { readFileSync } from 'node:fs'
import { seeded, createSearch, futureScores, sampler } from '../public/model.js'
import { withForecast } from '../public/forecast.js'
import { beats, legal, rank, suit, winner } from '../public/rules.js'
import { network, brier, loss, modes } from './observed-net.js'
import { playGame } from './value-games.js'
import { hidden, sample, actor, inference } from './observed-tasks.js'
import { playEvidence } from '../public/opponents.js'

// Probabilities are normalized across players. A zero output layer starts at
// the reference distribution, with a tiny floor for unseen simulated wins.
export function residualInputs(v, row, trials, effective) {
  const raw = row.equity,
    live = row.forecast?.equity ?? raw
  const avg = v.scores.reduce((a, b) => a + b) / raw.length
  return raw.map((p, j) => [
    1,
    raw.length / 10,
    v.size / 26,
    +(v.phase === 'call'),
    v.played.length / (v.size * raw.length),
    +(j === v.me),
    p,
    live[j],
    live[j] - p,
    row.forecast?.alpha ?? 0,
    Math.tanh((v.scores[j] - avg) / (6 * Math.sqrt(v.size))),
    row.hits[j],
    Math.sqrt(32 / trials),
    effective / trials,
    Math.max(...raw),
    p * (1 - p),
  ])
}

export function residual(state, n, seed, rate, i, start, budget = rate ? 96 : 384) {
  const rng = seeded(seed ^ 77384),
    size = 2 + Math.floor(rng() * (Math.floor(52 / n) - 1))
  const bid = Math.floor(i / 9) % 2 === 0,
    turn = bid ? 0 : Math.floor(rng() * (size - 1))
  const balanced = Math.floor(i / 18) % 3
  let v, action
  const y = playGame(
    start + i,
    null,
    (view, a) => {
      if (view.size === size && view.played.length === turn * n && (view.phase === 'call') === bid) {
        v = view
        action = a
      }
    },
    [true, false, 'behavior'][balanced],
    undefined,
    n,
  )
  const seats = Array(n).fill(null)
  const s = withForecast(v, seats, createSearch(v, seats, seeded(seed ^ 13573), action))
  if (s.warmup) for (let t = 0; t < Math.min(1024, budget); t++) s.warmup()
  for (let t = 0; t < budget; t++) s.add(futureScores(size, seats, rng))
  const {
    rows: [row],
    effective,
  } = s.results()
  const live = row.forecast?.equity ?? row.equity
  const xs = residualInputs(v, row, budget, effective)
  const output = {
    strata: [bid ? 'bid' : turn ? 'later' : 'opening', ['medium', 'mixed', 'diverse'][balanced]],
    live: brier(live, y),
    mc: brier(row.equity, y),
  }
  for (const mode of ['raw', ...modes]) {
    const base = mode === 'raw' ? row.equity : live
    const p = network(
      state,
      'correct-' + mode,
      n,
      mode === 'raw' ? 'shared' : mode,
      xs[0].length,
    )(
      xs,
      base.map((q) => Math.log(Math.max(1e-6, q))),
      rate * 0.25,
      y,
    )
    output[mode + 'Brier'] = brier(p, y)
    output[mode + 'Delta'] = brier(p, y) - output.live
    output[mode + 'LossDelta'] = loss(p, y) - loss(live, y)
    output[mode + 'ActorDelta'] = (p[0] - Number(y === 0)) ** 2 - (live[0] - Number(y === 0)) ** 2
  }
  return output
}

// Only the observer's hand and public information may enter an example.
export function observer(before, me) {
  const { known, hand, ...v } = before
  return { ...v, me, hand: known[me] }
}
function bucket(v) {
  return Math.sign(v.calls[v.turn] - v.won[v.turn])
}
export function opportunity(v, rng, draws) {
  if (v.known || v.me === v.turn || !v.trick.length) throw Error('Expected public rival reply')
  const draw = sampler(v),
    high = winner(v.trick).card
  let forced = 0,
    choice = 0
  for (let k = 0; k < draws; k++) {
    const options = legal(draw(rng)[v.turn], v.trick)
    if (options.some((c) => beats(c, high))) {
      if (options.every((c) => beats(c, high))) forced++
      else choice++
    }
  }
  return [forced / draws, choice / draws]
}
export function habits(v, prior, seed, draws = 12) {
  const rng = seeded(seed ^ 661723),
    seat = v.turn
  const need = v.calls[seat] - v.won[seat],
    n = v.calls.length,
    high = winner(v.trick).card
  const [forced, choice] = opportunity(v, rng, draws * 4)
  const base = [
    1,
    n / 10,
    need / 8,
    +!need,
    +(need < 0),
    v.trick.length / n,
    rank(high) / 14,
    +(suit(high) === 3),
    v.played.length / (n * v.size),
    +(v.trick.length === n - 1),
    forced,
    choice,
  ]
  let mass = 0,
    take = 0,
    recent = 0,
    weight = 0,
    matched = 0,
    matchedWeight = 0
  for (const past of prior.slice(-12).reverse()) {
    const [must, flex] = opportunity(past.view, rng, draws)
    const took = beats(past.card, winner(past.view.trick).card)
    // Estimate how often a reply was optional conditional on its direction.
    const optional = (flex * 0.5) / Math.max(1e-9, (took ? must : 1 - must - flex) + flex * 0.5)
    const sign = took ? 1 : -1
    take += sign * optional
    mass += optional
    const w = optional * 0.85 ** weight++
    recent += sign * w
    if (bucket(past.view) === bucket(v)) {
      matched += sign * w
      matchedWeight += w
    }
  }
  return [
    ...base,
    take / (mass + 4),
    mass / 12,
    recent / (mass + 4),
    matched / (matchedWeight + 2),
    matchedWeight / 12,
  ]
}

export function context(state, n, seed, rate, i, start) {
  const { g, levels } = sample(n, seed)
  // Find a reply by a rival. Keep the historical prefix separate from the label.
  const rng = seeded(seed ^ 2719)
  if (!g.trick.length) g.play(g.turn, actor(g.view(g.turn), levels, rng))
  return scoreReply(state, g, seed, rate, () => actor(g.view(g.turn), levels, rng))
}

export function scoreReply(state, g, seed, rate, reply) {
  const v = g.view((g.turn + g.count - 1) % g.count)
  const n = g.count
  const prior = g.history
    .filter(({ before: b }) => b.phase === 'play' && b.turn === v.turn && b.trick.length)
    .map((r) => ({ view: observer(r.before, v.me), card: r.action }))
  const x = habits(v, prior, seed)
  const high = winner(v.trick).card
  const y = +beats(reply(), high)
  // Actual options are used for reporting only.
  const flexible = new Set(legal(g.hands[v.turn], v.trick).map((c) => beats(c, high))).size > 1
  const out = {
    strata: [
      flexible ? 'optional' : 'forced',
      ['over', 'at', 'below'][bucket(v) + 1],
      prior.length >= 4 ? 'history' : 'sparse',
    ],
  }
  for (const name of ['base', 'pattern', 'heads', 'separate']) {
    const a = name === 'base' ? x.map((z, j) => (j < 12 ? z : 0)) : x
    const mode = name === 'heads' || name === 'separate' ? name : 'shared'
    const p = network(
      state,
      'reply-' + name,
      n,
      mode,
      x.length,
    )([x.map(() => 0), a], [0, 0], rate * 0.5, y)
    out[name + 'Brier'] = (p[1] - y) ** 2
    out[name + 'Loss'] = loss(p, y)
    out[name + 'Delta'] = out[name + 'Brier'] - out.baseBrier
    out[name + 'LossDelta'] = out[name + 'Loss'] - out.baseLoss
  }
  return out
}

const frozen = JSON.parse(
  readFileSync(new URL('../research/patterns-v1/deal-heads.json', import.meta.url)),
)
export function headsUp(state, n, seed, rate, i, start, draws = 1024, budget = 384) {
  const game = sample(n, seed),
    { v, g, levels } = game
  const result = hidden(frozen, game, seed, 0, draws)
  const action = actor(v, levels, g.random)
  g.play(0, action)
  while (g.phase !== 'round') {
    if (g.phase === 'trick') g.collect()
    else g.play(g.turn, actor(g.view(g.turn), levels, g.random))
  }
  const hit = +(g.won[0] === v.calls[0])
  const { encode } = inference(v)
  const net = network(frozen, 'deal', n, 'heads', 14)
  function corrected(...args) {
    const evidence = playEvidence(...args)
    return (hands) => {
      const { x } = encode(hands)
      const p = net([x.map(() => 0), x], [0, 0])
      return (evidence(hands) * p[1]) / p[0]
    }
  }
  const predict = (fn) => {
    const s = createSearch(v, [null, null], seeded(seed ^ 3945), action, fn)
    if (s.warmup) for (let t = 0; t < budget; t++) s.warmup()
    for (let t = 0; t < budget; t++) s.add()
    return s.results().rows[0].exact
  }
  const base = predict(),
    alt = predict(corrected)
  return { ...result, exactDelta: (alt - hit) ** 2 - (base - hit) ** 2 }
}
