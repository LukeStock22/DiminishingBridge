import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { run } from './observed-run.js'
import { game, predict, replyPolicy } from './validate-models.js'
import { network, brier, loss } from './observed-net.js'
import { observer, opportunity, residualInputs } from './patterns.js'
import { seeded } from '../public/model.js'
import { signals } from '../public/dynamic-share.js'
import { mixedChance } from '../public/table-evidence.js'
import counts from '../public/table-counts.js'
import { legal, winner, beats } from '../public/rules.js'
import { features, candidate } from '../public/features.js'
import { estimateCall } from '../public/strategy.js'

// A shared draw gives the two learned forecast methods exactly the same test.
export const plans = {
  habits: [0, 21600, 5, 121000000],
  forecasts: [48000, 12000, 10, 122000000],
  six: [0, 2400, 1, 123000000],
  strategic: [108000, 36000, 20, 124000000],
}
function metrics(key, p, base, y, me = 0) {
  assert(Math.abs(p.reduce((a, b) => a + b) - 1) < 1e-8 && p.every((q) => q >= 0 && q <= 1))
  return {
    [key + 'Brier']: brier(p, y),
    [key + 'Delta']: brier(p, y) - brier(base, y),
    [key + 'LossDelta']: loss(p, y) - loss(base, y),
    [key + 'ActorDelta']: (p[me] - +(y === me)) ** 2 - (base[me] - +(y === me)) ** 2,
  }
}

// Softmax over sources, with one set of coefficients per table size.
// Gradient of negative log likelihood through the convex mixture.
export function mix(state, key, x, sources, y, rate) {
  const w = (state[key] ??= sources.map(() => x.map(() => 0)))
  const z = w.map((row) => row.reduce((s, t, j) => s + t * x[j], 0))
  const exp = z.map((t) => Math.exp(t - Math.max(...z))),
    total = exp.reduce((a, b) => a + b)
  const weights = exp.map((t) => t / total)
  const p = sources[0].map((_, j) => sources.reduce((s, row, k) => s + weights[k] * row[j], 0))
  if (rate)
    w.forEach((row, k) => {
      const grad = weights[k] * (sources[k][y] / Math.max(1e-12, p[y]) - 1)
      for (let j = 0; j < x.length; j++) row[j] += rate * (grad * x[j] - 0.001 * row[j])
    })
  return p
}
export function forecasts(state, v, a, seed, trials, y, rate, six, audit) {
  let out
  const { live, alt } = predict(
    v,
    a,
    seed,
    trials,
    ['oddsCheck'],
    undefined,
    (row, effective, v2, special) => {
      const base = row.forecast.equity,
        raw = row.equity
      const n = raw.length
      assert(v2.every((q, j) => Math.abs(raw[j] + row.forecast.alpha * (q - raw[j]) - base[j]) < 1e-8))
      out = { live: brier(base, y), ...metrics('raw', raw, base, y, v.me) }
      if (six) return
      const x = signals({
        equity: raw,
        second: special,
        bid: v.phase === 'call',
        p: mixedChance(v.profiles, counts),
        size: v.size,
        trials,
      })
      x.push(
        effective / trials,
        Math.max(...special),
        Math.max(...v2),
        v2.reduce((s, q, j) => s + Math.abs(q - special[j]), 0),
      )
      const tuned = mix(state, 'two' + n, x, [raw, special], y, rate)
      const three = mix(state, 'three' + n, x, [raw, v2, special], y, rate)
      // Learn corrections directly against final winners with deployed odds as offset.
      const xs = residualInputs(v, row, trials, effective).map((r, j) => [
        ...r,
        v2[j],
        special[j],
        special[j] - v2[j],
        ...x.slice(2, 4),
        ...x.slice(6, 8),
        v.phase === 'play' ? (v.calls.reduce((a, b) => a + b) - v.size) / v.size : 0,
      ])
      const joint = network(
        state,
        'joint',
        n,
        'heads',
        xs[0].length,
      )(
        xs,
        base.map((t) => Math.log(Math.max(1e-6, t))),
        rate * 0.25,
        y,
      )
      audit?.(joint, undefined, xs, base)
      Object.assign(
        out,
        metrics('tuned', tuned, base, y, v.me),
        metrics('three', three, base, y, v.me),
        metrics('joint', joint, base, y, v.me),
      )
    },
  )
  audit?.(live, alt)
  return { ...out, ...metrics('fixed', alt, live, y, v.me) }
}

// Infer tendencies only from past public moves. Never use actual hidden options.
export function roundPolicy(history, n, seed, counters) {
  const rng = seeded(seed ^ 232907),
    draw = seeded(seed ^ 782134)
  const profiles = Array.from({ length: n }, () => new Map())
  const bucket = (calls, won, j) => Math.sign(calls[j] - won[j])
  for (const { before: b, action } of history) {
    const j = b.turn
    if (b.phase !== 'play' || !j || !b.trick.length) continue
    const v = observer(b, 0),
      [forced, flex] = opportunity(v, rng, 16)
    const took = beats(action, winner(v.trick).card)
    const optional = (0.5 * flex) / Math.max(1e-9, (took ? forced : 1 - forced - flex) + 0.5 * flex)
    const key = bucket(v.calls, v.won, j)
    const [mass, sum] = profiles[j].get(key) ?? [0, 0]
    profiles[j].set(key, [0.9 * mass + optional, 0.9 * sum + optional * (+took - 0.5)])
  }
  return (hand, pile, ctx) => {
    const j = ctx.seat
    if (!j || !pile.length || hand.length < 2) return
    const [mass, sum] = profiles[j].get(bucket(ctx.calls, ctx.won, j)) ?? [0, 0]
    if (!mass) return
    const high = winner(pile).card,
      options = legal(hand, pile)
    const take = options.filter((c) => beats(c, high)),
      duck = options.filter((c) => !beats(c, high))
    if (!take.length || !duck.length) return
    counters.flex++
    if (draw() >= Math.min(0.25, Math.abs(sum) / (mass + 4))) return
    counters.overrides++
    return sum > 0 ? Math.min(...take) : Math.max(...duck)
  }
}

function replies(v, a, history, seed, trials, result) {
  const counts = { flex: 0, overrides: 0 }
  const base = predict(v, a, seed, trials, [])
  const first = replyPolicy(v, a, history, seed)
  const one = first ? predict(v, a, seed, trials, [], first) : base
  const all = predict(v, a, seed, trials, [], roundPolicy(history, v.calls.length, seed, counts))
  const r = result.rounds[v.round - 1],
    hit = +(r.calls[0] === r.won[0])
  const error = (p) => (p.exact - hit) ** 2
  return {
    ...counts,
    liveExact: error(base),
    fullExactDelta: error(all) - error(base),
    firstExactDelta: error(one) - error(base),
    ...metrics('full', all.live, base.live, result.winner),
    ...metrics('first', one.live, base.live, result.winner),
  }
}

// A paired treatment changes one sealed call. Subsequent cards and playoff
// results are allowed to change. Four regression outputs learn the differences.
export function bidVector(v, call, ref) {
  const n = v.calls.length,
    guess = estimateCall(v.hand, n),
    others = v.scores.slice(1)
  return [
    ...candidate(features(v.hand, n, 2), call, guess),
    (call - ref) / 3,
    ref / 5,
    Math.tanh((v.scores[0] - Math.max(...others)) / (6 * Math.sqrt(v.size))),
    Math.tanh((v.scores[0] - others.reduce((a, b) => a + b) / (n - 1)) / (6 * Math.sqrt(v.size))),
    1 / v.size,
  ]
}
export function outputs(state, x, rate = 0, target) {
  const rng = seeded(123817),
    d = x.length
  const w = (state.input ??= Array.from({ length: 24 }, () =>
    x.map(() => (2 * (rng() - 0.5)) / Math.sqrt(d)),
  ))
  const heads = (state.heads ??= Array.from({ length: 4 }, () => w.map(() => 0)))
  const h = w.map((row) => Math.tanh(row.reduce((s, t, j) => s + t * x[j], 0)))
  const p = heads.map((row) => row.reduce((s, t, j) => s + t * h[j], 0))
  if (rate)
    for (let i = 0; i < h.length; i++) {
      let delta = 0
      for (let k = 0; k < 4; k++) {
        const err = target[k] - p[k]
        delta += err * heads[k][i]
        heads[k][i] += rate * err * h[i]
      }
      for (let j = 0; j < d; j++) w[i][j] += rate * delta * (1 - h[i] ** 2) * x[j]
    }
  return p
}
function strategic(state, n, seed, rate, pop, size) {
  let v, ref
  const play = (call) =>
    game(n, seed, false, pop, null, (view, a) => {
      if (view.size !== size) return a
      v ??= view
      ref ??= a
      return call ?? a
    })
  const base = play(),
    index = v.round - 1
  const actions = [...new Set([ref - 1, ref + 1, ref - 2, ref + 2, estimateCall(v.hand, n)])].filter(
    (c) => c >= 0 && c <= size && c !== ref,
  )
  const score = (g) => {
    const r = g.rounds[index],
      p = r.earned[0]
    return [
      +(r.won[0] === r.calls[0]),
      p / 10,
      (p - r.earned.slice(1).reduce((a, b) => a + b) / (n - 1)) / 10,
      g.win,
    ]
  }
  const baseline = score(base)
  const diff = (c) => score(play(c)).map((x, j) => x - baseline[j])
  if (rate) {
    const c = actions[Math.floor(seeded(seed ^ 71936)() * actions.length)]
    outputs(state, bidVector(v, c, ref), rate * 0.25, diff(c))
    return {}
  }
  const choices = actions.map((c) => ({ c, p: outputs(state, bidVector(v, c, ref)) }))
  const cache = new Map([[ref, [0, 0, 0, 0]]])
  const result = { liveWin: base.win, livePoints: baseline[1] * 10, liveHit: baseline[0] }
  for (const [j, name] of ['exact', 'points', 'relative', 'win'].entries()) {
    let pick = ref,
      best = 0
    for (const { c, p } of choices)
      if (p[j] > best) {
        pick = c
        best = p[j]
      }
    if (!cache.has(pick)) cache.set(pick, diff(pick))
    const [hit, points, margin, win] = cache.get(pick)
    Object.assign(result, {
      [name + 'Changed']: +(pick !== ref),
      [name + 'HitDelta']: hit,
      [name + 'PointsDelta']: points * 10,
      [name + 'MarginDelta']: margin * 10,
      [name + 'WinDelta']: win,
    })
  }
  return result
}

export function study(task, budget) {
  const six = task === 'six',
    width = six ? 1 : task === 'forecasts' ? 4 : 9
  return {
    seats: (i) => (six ? 6 : (width === 4 ? 3 : 2) + (i % width)),
    step(state, n, seed, rate, i) {
      const block = Math.floor(i / width),
        pop = Math.floor(block / 2) % 3
      const rng = seeded(seed ^ 782034),
        max = Math.floor(52 / n)
      const strata = [['medium', 'mixed', 'diverse'][pop]]
      if (task === 'strategic')
        return { strata, ...strategic(state, n, seed, rate, pop, 1 + Math.floor(rng() * max)) }
      const size = 2 + Math.floor(rng() * (max - 1)),
        call = task !== 'habits' && block % 2 === 0
      const turn = call ? 0 : Math.floor(rng() * (size - 1))
      let v, a, prior
      const g = game(n, seed, false, pop, (view, action, history) => {
        if (view.size !== size || view.played.length !== turn * n || (view.phase === 'call') !== call)
          return
        v = view
        a = action
        if (task === 'habits') prior = history.slice()
      })
      assert(v && !v.known && v.me === 0)
      const trials = budget ?? (six ? 100000 : rate ? [64, 128, 384][Math.floor(block / 6) % 3] : 384)
      const row =
        task === 'habits'
          ? replies(v, a, prior, seed, trials, g)
          : forecasts(state, v, a, seed, trials, g.winner, rate, six)
      return { strata: [...strata, call ? 'bid' : 'play'], ...row }
    },
  }
}
const root = resolve(process.env.NEXT_DIR || 'experiments/next-v1')
async function main(task) {
  if (task === 'status') {
    for (const [k, [train, test]] of Object.entries(plans)) {
      const file = resolve(root, k + '.json'),
        done = existsSync(file) ? JSON.parse(readFileSync(file)).done : 0
      const label = done === train + test ? 'complete' : done < train ? 'training' : 'testing'
      console.log(
        k,
        label,
        done + '/' + (train + test),
        ((100 * done) / (train + test)).toFixed(2) + '%',
      )
    }
    return
  }
  assert(Object.hasOwn(plans, task))
  await run(task, root, plans[task], Infinity, study(task))
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main(process.argv[2])
