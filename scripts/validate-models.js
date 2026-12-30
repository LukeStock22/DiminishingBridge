import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Game } from '../game.js'
import { withForecast } from '../public/forecast.js'
import { equity } from '../public/game-value.js'
import v2 from '../public/value-v2.js'
import { share } from '../public/dynamic-share.js'
import weights from '../public/dynamic-weights.js'
import counts from '../public/table-counts.js'
import { mixedChance, displayShares } from '../public/table-evidence.js'
import { createSearch, seeded, futureScores } from '../public/model.js'
import { features, candidate } from '../public/features.js'
import { estimateCall } from '../public/strategy.js'
import { beats, legal, winner } from '../public/rules.js'
import { network, brier, loss } from './observed-net.js'
import { actor, roster } from './observed-tasks.js'
import { boardInputs } from './observed-extra.js'
import { habits, observer, residualInputs } from './patterns.js'
import { run } from './observed-run.js'

const read = (file) => JSON.parse(readFileSync(file))
const frozen = Object.freeze(read(new URL('../research/validation-v1/frozen.json', import.meta.url)))
for (const model of Object.values(frozen)) Object.freeze(model.heads)

export const studies = {
  bidCheck: [0, 36000, 10, 101000000],
  oddsCheck: [0, 9600, 5, 102000000],
  correction: [0, 2160, 1, 103000000],
  replies: [0, 10800, 5, 104000000],
  combined: [0, 1440, 1, 105000000],
}
const budget = { oddsCheck: 384, correction: 100000, replies: 384, combined: 100000 }

export function bid(hand, n) {
  const base = features(hand, n, 2),
    guess = estimateCall(hand, n),
    score = network(frozen, 'bid', n, 'heads', 35)
  let best = -1,
    pick
  for (let a = Math.max(0, guess - 3); a <= Math.min(hand.length, guess + 3); a++) {
    const x = candidate(base, a, guess),
      p = score([x.map(() => 0), x], [0, 0])[1]
    if (p > best) {
      pick = a
      best = p
    }
  }
  return pick
}

// Give each round its own random stream so a different leader or policy
// cannot change the next deal. All paired measurements use one row per game.
export function game(n, seed, alternative, population, visit, chooseBid) {
  const g = new Game(n, seeded(seed)),
    rng = seeded(seed ^ 71432)
  const levels =
    population === 0
      ? g.active.map(() => 'Medium')
      : population === 1
        ? g.active.map(() => ['Medium', 'Learned', 'Easy'][Math.floor(rng() * 3)])
        : roster(n, rng)
  levels[0] = 'Learned'
  let random = seeded(seed ^ 473131)
  while (g.phase !== 'over') {
    if (g.phase === 'trick') {
      g.collect()
      continue
    }
    if (g.phase === 'round') {
      const key = seed + Math.imul(987391, g.results.length)
      g.random = seeded(key)
      random = seeded(key ^ 473131)
      g.nextRound()
      continue
    }
    const calling = g.phase === 'call',
      seat = calling ? g.calls.indexOf(null) : g.turn
    const v = g.view(seat),
      mine = g.active[seat] === 0
    let a =
      calling && mine && alternative
        ? bid(v.hand, g.count)
        : actor(
            v,
            g.active.map((j) => levels[j]),
            random,
          )
    if (chooseBid && mine && calling && g.results.length < g.rounds) a = chooseBid(v, a)
    if (mine && v.size > 1) visit?.(v, a, g.history)
    if (calling) g.call(seat, a)
    else g.play(seat, a)
  }
  const rounds = g.results.slice(0, g.rounds)
  return {
    winner: g.finalists[0],
    win: +(g.finalists[0] === 0),
    hit: rounds.filter((r) => r.calls[0] === r.won[0]).length / g.rounds,
    points: rounds.reduce((s, r) => s + r.earned[0], 0) / g.rounds,
    rounds,
  }
}

export function replyPolicy(v, a, history, seed) {
  if (v.phase !== 'play' || v.trick.length === v.calls.length - 1) return
  const prior = history
    .filter(({ before: b }) => b.phase === 'play' && b.turn === 1 && b.trick.length)
    .map((r) => ({ view: observer(r.before, 0), card: r.action }))
  if (!prior.length) return
  const next = {
    ...v,
    turn: 1,
    hand: v.hand.filter((c) => c !== a),
    trick: [...v.trick, { seat: 0, card: a }],
  }
  const x = habits(next, prior, seed)
  if (!x[11] || !x[13]) return
  const predict = (name, z) =>
    network(frozen, 'reply-' + name, v.calls.length, 'shared', 17)([z.map(() => 0), z], [0, 0])[1]
  const change =
    predict('pattern', x) -
    predict(
      'base',
      x.map((z, i) => (i < 12 ? z : 0)),
    )
  const chance = Math.min(0.25, Math.abs(change) / Math.max(0.15, x[11]))
  const rng = seeded(seed ^ 58291)
  return (hand, pile, ctx) => {
    if (ctx.seat !== 1 || pile.length !== next.trick.length || pile.at(-1).card !== a || rng() >= chance)
      return
    const high = winner(pile).card,
      options = legal(hand, pile)
    const take = options.filter((c) => beats(c, high)),
      duck = options.filter((c) => !beats(c, high))
    if (take.length && duck.length) return change > 0 ? Math.min(...take) : Math.max(...duck)
  }
}

export function predict(v, a, seed, trials, options, policy, capture) {
  const n = v.calls.length,
    seats = Array(n).fill(null),
    sum = seats.map(() => 0),
    cache = new Map()
  const search = createSearch(v, seats, seeded(seed ^ 3175), a, undefined, undefined, undefined, policy)
  const value = options.includes('oddsCheck') ? network(frozen, 'value', n, 'heads', 21) : null
  const original = capture && value ? seats.map(() => 0) : null
  let mass = 0
  const sim = withForecast(
    v,
    seats,
    !value
      ? search
      : {
          ...search,
          add(f, train, trial, observe) {
            search.add(f, train, trial, (action, s, w) => {
              observe(action, s, w)
              const key = s.join(',')
              let p = cache.get(key)
              if (!p) {
                const q = equity(s, v.profiles, v.size - 1, v2.weights)
                p = value(
                  boardInputs(s, v.profiles, v.size - 1),
                  q.map((t) => Math.log(Math.max(1e-12, t))),
                )
                if (cache.size >= 8192) cache.clear()
                if (original) p = p.concat(q)
                cache.set(key, p)
              }
              if (original) for (let j = 0; j < n; j++) original[j] += w * p[n + j]
              mass += w
              for (let j = 0; j < n; j++) sum[j] += w * p[j]
            })
          },
        },
  )
  const random = seeded(seed ^ 81245)
  if (sim.warmup) for (let i = 0; i < Math.min(1024, trials); i++) sim.warmup()
  for (let i = 0; i < trials; i++) sim.add(futureScores(v.size, seats, random))
  const {
    rows: [row],
    effective,
  } = sim.results()
  const live = row.forecast?.equity ?? row.equity
  let alt = live
  if (value) {
    assert(mass > 0)
    const second = sum.map((t) => t / mass)
    capture?.(
      row,
      effective,
      original.map((t) => t / mass),
      second,
    )
    const alpha = share(
      {
        equity: row.equity,
        second,
        bid: v.phase === 'call',
        p: mixedChance(v.profiles, counts),
        size: v.size,
        trials,
      },
      weights,
    )
    alt = displayShares(row.equity, second, alpha)
    row.forecast = { equity: alt, alpha }
  }
  if (options.includes('correction')) {
    alt = network(
      frozen,
      'correct-separate',
      n,
      'separate',
      16,
    )(
      residualInputs(v, row, trials, effective),
      alt.map((t) => Math.log(Math.max(1e-6, t))),
    )
  }
  return { live, alt, exact: row.hits[0] }
}

export function study(task, options = [task], trials = budget[task]) {
  const narrow = options.includes('oddsCheck'),
    width = narrow ? 4 : 9
  return {
    seats: (i) => (narrow ? 3 : 2) + (i % width),
    step(_, n, seed, rate, i) {
      const block = Math.floor(i / width),
        population = Math.floor(block / 2) % 3
      const strata = [['medium', 'mixed', 'diverse'][population]]
      if (task === 'bidCheck') {
        const ref = game(n, seed, false, population),
          alt = game(n, seed, true, population)
        return {
          strata,
          live: ref.hit,
          model: alt.hit,
          hitDelta: alt.hit - ref.hit,
          pointsDelta: alt.points - ref.points,
          winDelta: alt.win - ref.win,
        }
      }
      const rng = seeded(seed ^ 183149),
        size = 2 + Math.floor(rng() * (Math.floor(52 / n) - 1))
      const call = task !== 'replies' && block % 2 === 0,
        turn = call ? 0 : Math.floor(rng() * (size - 1))
      let v, a, policy
      const result = game(n, seed, options.includes('bidCheck'), population, (view, action, history) => {
        if (view.size !== size || view.played.length !== turn * n || (view.phase === 'call') !== call)
          return
        v = view
        a = action
        if (options.includes('replies')) policy = replyPolicy(v, a, history, seed)
      })
      assert(v && !v.known && v.me === 0)
      const alt = predict(v, a, seed, trials, options, policy)
      const ref = policy ? predict(v, a, seed, trials, [], undefined) : alt
      const y = result.winner
      const hit = +(result.rounds[v.round - 1].calls[0] === result.rounds[v.round - 1].won[0])
      const live = brier(ref.live, y),
        model = brier(alt.alt, y)
      return {
        strata: [...strata, call ? 'bid' : 'play', policy ? 'adjustable' : 'standard'],
        live,
        model,
        brierDelta: model - live,
        lossDelta: loss(alt.alt, y) - loss(ref.live, y),
        actorDelta: (alt.alt[0] - result.win) ** 2 - (ref.live[0] - result.win) ** 2,
        exactDelta: (alt.exact - hit) ** 2 - (ref.exact - hit) ** 2,
      }
    },
  }
}

export function qualifies({ task, config, results }) {
  assert(task in studies && task !== 'combined')
  assert.deepEqual(config, studies[task])
  const bidding = task === 'bidCheck'
  const primary = bidding ? 'hitDelta' : task === 'replies' ? 'exactDelta' : 'brierDelta'
  const sign = bidding ? 1 : -1
  const safety = bidding ? ['pointsDelta', 'winDelta'] : ['lossDelta', 'actorDelta', 'brierDelta']
  function metric(group, name, count) {
    const { n, mean, margin95 } = results[group][name]
    assert(n === count && Number.isFinite(mean) && Number.isFinite(margin95) && margin95 >= 0)
    return { gain: sign * mean, margin: (margin95 * 2.5) / 1.96 }
  }
  const total = config[1],
    { gain, margin } = metric('all', primary, total)
  const width = task === 'oddsCheck' ? 4 : 9
  for (let i = 0; i < width; i++) {
    const seat = metric(i + (width === 4 ? 3 : 2), primary, total / width)
    if (seat.gain < -seat.margin) return false
  }
  return gain > margin && safety.every((k) => metric('all', k, total).gain >= 0)
}

const singles = Object.keys(studies).filter((k) => k !== 'combined')
const root = resolve(process.env.VALIDATION_DIR || 'experiments/validation-v1')
function workerStatus(task) {
  const path = resolve(root, task + '.pid')
  if (!existsSync(path)) return null
  try {
    process.kill(Number(readFileSync(path)), 0)
    return 'running'
  } catch (e) {
    if (e.code === 'EPERM') return 'PID present, activity unverified'
    if (['ESRCH', 'ENOENT'].includes(e.code)) return null
    throw e
  }
}
function eligible() {
  if (!singles.every((k) => existsSync(resolve(root, k + '-report.json')))) return null
  return singles.filter((k) => {
    const report = read(resolve(root, k + '-report.json'))
    assert.equal(k, report.task)
    return qualifies(report)
  })
}
async function main(task) {
  if (task === 'status') {
    for (const [k, config] of Object.entries(studies)) {
      const file = resolve(root, k + '.json'),
        done = existsSync(file) ? read(file).done : 0
      const choices = k === 'combined' ? eligible() : null
      const path = resolve(root, k + '-report.json')
      let status = workerStatus(k)
      if (existsSync(path)) {
        status =
          k === 'combined'
            ? 'complete, review required'
            : qualifies(read(path))
              ? 'complete, screen passed'
              : 'complete, screen failed'
      } else if (k === 'combined' && !choices) status = 'waiting'
      else if (choices && choices.length < 2) status = 'skipped'
      console.log(
        k,
        done + '/' + config[1],
        ((100 * done) / config[1]).toFixed(2) + '%',
        status ?? 'resume needed',
      )
    }
    return
  }
  assert(Object.hasOwn(studies, task))
  let choices = [task]
  if (task === 'combined') {
    choices = eligible()
    if (!choices) throw Error('Incomplete individual reports')
    console.log('Qualified:', choices)
    if (choices.length < 2) {
      console.log('Combination skipped')
      return
    }
  }
  const config = task === 'combined' ? [...studies.combined, ...choices] : studies[task]
  await run(task, root, config, Infinity, study(task, choices))
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await main(process.argv[2])
