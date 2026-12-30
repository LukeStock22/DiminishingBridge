import { Game } from '../game.js'
import { botMove, seeded, sampler, bidWeight, createSearch, futureScores } from '../public/model.js'
import { deck, legal, suit, rank, leader, points, deal } from '../public/rules.js'
import { estimateCall, finish, observations } from '../public/strategy.js'
import { playEvidence, style } from '../public/opponents.js'
import { learnedCall } from '../public/bidding.js'
import { features, candidate } from '../public/features.js'
import { neuralPlay } from '../public/card-policy.js'
import champion from '../public/play-weights.js'
import { actionGroup } from './connected-actions.js'
import { reference } from './rollout-study.js'
import { network, best, modes, brier, loss } from './observed-net.js'

export function ctx(v) {
  return {
    seat: v.me,
    calls: v.calls,
    won: v.won,
    info: observations(v.calls.length, [...v.played, ...v.trick]),
  }
}
export function actor(v, levels, rng) {
  const level = levels[v.me], shift = { Medium: 0, Cautious: -1, Bold: 1 }[level]
  // These studies and the lesson examples drawn from them used the CPU rules from before the
  // December 2026 bidding update: a formula bid, shifted by style, and Medium's card play.
  if (shift !== undefined) return v.phase === 'call'
    ? Math.max(0, Math.min(v.size, estimateCall(v.hand, levels.length) + shift))
    : botMove(v, levels.map(() => 'Medium'), rng)
  if (level !== 'Learned') return botMove(v, levels, rng)
  return v.phase === 'call'
    ? learnedCall(v.hand, levels.length)
    : neuralPlay(v.hand, v.trick, ctx(v), champion)
}
export function roster(n, rng) {
  const pool = ['Learned', 'Medium', 'Easy', 'Bold', 'Cautious', 'Random']
  return Array.from({ length: n }, () => pool[Math.floor(rng() * pool.length)])
}
// One decision per independent game. Advance preceding rounds to construct real public profiles.
export function sample(n, seed, choice = false) {
  const rng = seeded(seed),
    levels = roster(n, rng)
  const g = new Game(n, rng)
  const size = 2 + Math.floor(rng() * (Math.min(g.rounds, choice ? 9 : 26) - 1))
  const target = 2 + Math.floor(rng() * (size - 1))
  while (true) {
    if (g.phase === 'round') {
      g.nextRound()
      continue
    }
    if (g.phase === 'trick') {
      g.collect()
      continue
    }
    const call = g.phase === 'call',
      seat = call ? g.calls.indexOf(null) : g.turn
    const v = g.view(seat)
    if (!call && seat === 0 && g.size === size && v.hand.length === target) return { v, g, levels }
    const a = actor(v, levels, rng)
    if (call) g.call(seat, a)
    else g.play(seat, a)
  }
}

export function groups({ v, g }, seed, budget = 384) {
  const cards = legal(v.hand, v.trick)
  if (cards.length < 2) return { forced: 1 }
  const removed = new Set(v.played.map((x) => x.card)),
    hand = new Set(cards)
  const group = (c) => actionGroup(c, hand, removed)
  const reps = [...new Set(cards.map(group))]
  const levels = v.calls.map(() => null)
  const rng = seeded(seed ^ 29739)
  const futures = Array.from({ length: budget }, () => futureScores(v.size, levels, rng))
  function run(actions) {
    const start = performance.now()
    const rows = actions.map((a) => {
      const s = createSearch(v, levels, seeded(seed ^ 354), a)
      if (s.warmup) for (let i = 0; i < Math.min(128, budget); i++) s.warmup()
      for (const f of futures) s.add(f)
      return s.results().rows[0]
    })
    rows.sort((a, b) => b.win - a.win || b.score - a.score || b.exact - a.exact)
    return { pick: rows[0].action, rows, ms: performance.now() - start }
  }
  let all, reduced
  if (seed & 1) {
    all = run(cards)
    reduced = run(reps)
  } else {
    reduced = run(reps)
    all = run(cards)
  }
  const changed = all.pick !== reduced.pick
  const replay = changed ? reference(g, v, [all.pick, reduced.pick], seed, 512) : null
  const spreads = reps.map((rep) => all.rows.filter((r) => group(r.action) === rep).map((r) => r.win))
  return {
    forced: 0,
    cards: cards.length,
    groups: reps.length,
    allMs: all.ms,
    groupMs: reduced.ms,
    changed: +changed,
    distinct: +(group(all.pick) !== reduced.pick),
    maxGap: Math.max(...spreads.map((x) => Math.max(...x) - Math.min(...x))),
    winDelta: changed ? (replay[1].wins - replay[0].wins) / 512 : 0,
  }
}

export function bids(state, n, seed, rate) {
  const rng = seeded(seed),
    size = 1 + Math.floor(rng() * Math.floor(52 / n))
  const hands = deal(n, size, rng),
    hand = hands[0],
    guess = estimateCall(hand, n)
  const levels = roster(n, rng)
  const calls = hands.map((h, i) => actor({ me: i, hand: h, phase: 'call', size }, levels, rng))
  const base = features(hand, n, 2)
  const rows = []
  for (let a = Math.max(0, guess - 3); a <= Math.min(size, guess + 3); a++) {
    calls[0] = a
    const random = seeded(seed ^ 82457)
    const won = finish(
      hands.map((h) => h.slice()),
      calls,
      Array(n).fill(0),
      leader(calls, random),
      [],
      random,
      levels,
      undefined,
      undefined,
      {
        styles: [],
        simulateCard: (h, t, c) =>
          levels[c.seat] === 'Learned' ? neuralPlay(h, t, c, champion) : undefined,
      },
    )
    rows.push({ a, x: candidate(base, a, guess), hit: +(won[0] === a), points: points(a, won[0]) })
  }
  const results = {}
  function record(name, row) {
    results[name + 'Hit'] = row.hit
    results[name + 'Points'] = row.points
    results[name + 'HitDelta'] = row.hit - results.liveHit
    results[name + 'PointsDelta'] = row.points - results.livePoints
  }
  record(
    'live',
    rows.find((r) => r.a === learnedCall(hand, n)),
  )
  for (const mode of modes) {
    const net = network(state, 'bid', n, mode, rows[0].x.length)
    // Zero feature vector is the reference logit for missing the call.
    const zero = rows[0].x.map(() => 0)
    const ps = rows.map((r) => net([zero, r.x], [0, 0])[1])
    if (rate) {
      const start = Math.floor(rng() * rows.length)
      for (let j = 0; j < rows.length; j++) {
        const r = rows[(start + j) % rows.length]
        net([zero, r.x], [0, 0], rate, r.hit)
      }
    }
    record(mode, rows[best(ps)])
    results[mode + 'Brier'] = rows.reduce((s, r, i) => s + (r.hit - ps[i]) ** 2, 0) / rows.length
  }
  return results
}

export function inference(v) {
  if (v.known) throw Error('Personal observations only')
  const n = v.calls.length,
    profiles = v.profiles.map((p) => style(p))
  const history = [...v.played, ...v.trick]
  const played = v.calls.map((_, i) => history.filter((x) => x.seat === i).map((x) => x.card))
  const evidence = playEvidence(
    v,
    v.calls.map(() => null),
    profiles,
  )
  const draw = sampler(v)
  const unseen = deck.filter((c) => !v.hand.includes(c) && !history.some((p) => p.card === c))
  function encode(hands) {
    const e = Math.log(evidence(hands)),
      b = Math.log(bidWeight(hands, played, v.calls, null, v.me, profiles))
    const x = [1, n / 10, v.size / 26, v.hand.length / v.size, b / 4, e / 4, 0, 0, 0, 0, 0, 0, 0, 0]
    for (let i = 0; i < n; i++) {
      if (i === v.me) continue
      const h = hands[i].concat(played[i]),
        p = profiles[i]
      const d = v.calls[i] - estimateCall(h, n),
        l = v.calls[i] - learnedCall(h, n)
      const trumps = hands[i].filter((c) => suit(c) === 3).length
      const strength = hands[i].reduce((s, c) => s + Number(rank(c) >= 12), 0)
      const need = v.calls[i] - v.won[i]
      const values = [
        Math.abs(d),
        Math.abs(l),
        d * p.shift,
        Math.abs(l) * p.strong,
        Math.abs(d) * (1 - p.strong),
        trumps * p.ruff,
        Math.abs(need - trumps),
        Math.abs(need - strength),
      ]
      values.forEach((a, j) => (x[6 + j] += a / (2 * n)))
    }
    return { x, offset: e + b }
  }
  return { draw, encode, unseen }
}

export function hidden(state, { v, g }, seed, rate, draws = rate ? 15 : 256) {
  const n = v.calls.length,
    rng = seeded(seed ^ 3579),
    { draw, encode, unseen } = inference(v)
  const hands = Array.from({ length: draws }, () => draw(rng))
  // Only in training is the actual deal one of the candidates.
  if (rate) hands.unshift(g.hands)
  const rows = hands.map(encode),
    offsets = rows.map((r) => r.offset)
  const net = network(state, 'deal', n, 'heads', rows[0].x.length)
  const p = net(
    rows.map((r) => r.x),
    offsets,
    rate,
  )
  if (rate) return {}
  const weights = offsets.map(Math.exp),
    sum = weights.reduce((a, b) => a + b)
  const baseline = weights.map((w) => w / sum)
  function score(ps) {
    const owners = deck.map(() => Array(n + 1).fill(0))
    hands.forEach((hs, j) =>
      hs.forEach((h, i) => {
        for (const c of h) owners[c][i] += ps[j]
      }),
    )
    let error = 0,
      log = 0
    for (const c of unseen) {
      const probs = owners[c]
      probs[n] = Math.max(0, 1 - probs.reduce((a, b) => a + b))
      const seat = g.hands.findIndex((h) => h.includes(c))
      const y = seat < 0 ? n : seat
      error += brier(probs, y)
      log += loss(probs, y)
    }
    return [error / unseen.length, log / unseen.length]
  }
  const [live, liveLoss] = score(baseline),
    [model, modelLoss] = score(p)
  return { live, model, liveLoss, modelLoss, brierDelta: model - live, lossDelta: modelLoss - liveLoss }
}
