import { Game } from '../game.js'
import { hardSearch, seeded, voids } from '../public/model.js'
import { beats, deck, legal, suit, rank, winner } from '../public/rules.js'
import { style } from '../public/opponents.js'
import { equity, features } from '../public/game-value.js'
import v2 from '../public/value-v2.js'
import { playGame } from './value-games.js'
import { specialist } from './rollout-study.js'
import { actor, sample, ctx, roster } from './observed-tasks.js'
import { network, modes, brier, loss } from './observed-net.js'

// Do not use even the actor's legal list. A spectator can only rule out
// cards held by the observer, cards already seen and proven suit voids.
export function replies(v, personal) {
  if (v.known || v.turn === v.me) throw Error('Expected a personal view of a rival')
  const seat = v.turn,
    need = v.calls[seat] - v.won[seat],
    n = v.calls.length
  const seen = new Set([...v.hand, ...[...v.played, ...v.trick].map((p) => p.card)])
  const empty = voids(v)[seat],
    high = v.trick.length ? winner(v.trick).card : null
  const profile = style(v.profiles[seat])
  const cards = deck.filter((c) => !seen.has(c) && !empty.has(suit(c)))
  const xs = cards.map((c) => {
    const x = [
      1,
      n / 10,
      v.size / 26,
      v.trick.length / n,
      rank(c) / 14,
      +(suit(c) === 3),
      +(high !== null && beats(c, high)),
      +(high !== null && suit(c) === suit(v.trick[0].card)),
      need / 5,
      +(need === 0),
      +(need < 0),
      v.calls[seat] / 5,
      v.played.length / (v.size * n),
    ]
    if (personal) x.push(profile.strong, profile.shift, profile.push, profile.ruff)
    return x
  })
  return { cards, xs }
}

export function behavior(state, n, seed, rate) {
  const { v, g, levels } = sample(n, seed)
  const rng = seeded(seed ^ 34951)
  g.play(0, actor(v, levels, rng))
  if (g.phase === 'trick') g.collect()
  // If the observer won, lead once to expose an opponent decision.
  if (g.turn === 0) g.play(0, actor(g.view(0), levels, rng))
  const publicView = g.view(0)
  const actual = actor(g.view(g.turn), levels, rng)
  const result = {}
  for (const name of ['context', 'personal']) {
    const { cards, xs } = replies(publicView, name === 'personal')
    const y = cards.indexOf(actual)
    if (y < 0) throw Error('Observed card outside public support')
    const p = network(
      state,
      name,
      n,
      'shared',
      xs[0].length,
    )(
      xs,
      cards.map(() => 0),
      rate,
      y,
    )
    result[name + 'Brier'] = brier(p, y)
    result[name + 'Loss'] = loss(p, y)
  }
  return {
    ...result,
    brierDelta: result.personalBrier - result.contextBrier,
    lossDelta: result.personalLoss - result.contextLoss,
  }
}

export function boardInputs(scores, profiles, left) {
  return features(scores, profiles, left).map((x, j) => {
    const rivals = scores.filter((_, k) => k !== j).sort((a, b) => b - a)
    const gaps = Array.from({ length: 9 }, (_, k) =>
      k < rivals.length ? Math.tanh((scores[j] - rivals[k]) / (6 * Math.sqrt(left))) : 0,
    )
    return [...x, ...gaps]
  })
}

export function value(state, n, seed, rate, i, start) {
  const left = 1 + Math.floor(seeded(seed)() * (Math.floor(52 / n) - 1))
  let rows, baseline
  const y = playGame(
    start + i,
    (scores, profiles, remaining) => {
      if (left !== remaining) return
      baseline = equity(scores, profiles, left, v2.weights)
      rows = boardInputs(scores, profiles, left)
    },
    undefined,
    'behavior',
    undefined,
    n,
  )
  const offsets = baseline.map((p) => Math.log(Math.max(1e-12, p)))
  const result = { v2Brier: brier(baseline, y), v2Loss: loss(baseline, y) }
  for (const mode of modes) {
    const p = network(state, 'value', n, mode, rows[0].length)(rows, offsets, rate, y)
    result[mode + 'Brier'] = brier(p, y)
    result[mode + 'BrierDelta'] = brier(p, y) - result.v2Brier
    result[mode + 'LossDelta'] = loss(p, y) - result.v2Loss
  }
  return result
}

const policies = new Map()
export function strategy(state, n, seed, rate, i, start, budget) {
  if (!policies.has(n)) policies.set(n, specialist(n))
  const seat = Math.floor(i / 4) % n
  const rosterIds = roster(n, seeded(seed ^ 193757))
  function game(use) {
    const g = new Game(n, seeded(seed))
    let futures = [],
      changed = 0,
      ms = 0
    while (g.phase !== 'over') {
      if (g.phase === 'round') {
        g.nextRound()
        futures = []
        continue
      }
      if (g.phase === 'trick') {
        g.collect()
        continue
      }
      const call = g.phase === 'call',
        j = call ? g.calls.indexOf(null) : g.turn
      const v = g.view(j),
        levels = g.active.map((s) => rosterIds[s])
      const key =
        seed ^
        Math.imul(g.results.length + 1, 877391) ^
        Math.imul(v.hand.length + 1, 13241) ^
        Math.imul(g.active[j] + 1, 30941) ^
        (call ? 34593 : 0)
      let a
      if (g.active[j] !== seat) a = actor(v, levels, seeded(key))
      else {
        const t = performance.now()
        if (
          use &&
          !call &&
          v.hand.length >= 3 &&
          v.hand.length <= 8 &&
          legal(v.hand, v.trick).length > 1
        ) {
          a = policies.get(n)(v.hand, v.trick, ctx(v), v.scores, v.size)
          changed++
        } else
          a = hardSearch(
            v,
            levels.map(() => null),
            { random: seeded(key), budget, focus: true, futures },
          ).action
        ms += performance.now() - t
      }
      if (call) g.call(j, a)
      else g.play(j, a)
    }
    return { won: +(g.finalists[0] === seat), ms, changed }
  }
  const base = game(false),
    alt = game(true)
  return {
    hard: base.won,
    specialist: alt.won,
    winDelta: alt.won - base.won,
    hardMs: base.ms,
    specialistMs: alt.ms,
    replacements: alt.changed,
  }
}
