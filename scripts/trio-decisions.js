import { position, reference } from './rollout-study.js'
import { methods, search, save, load, config } from './trio.js'
import { seeded, futureScores } from '../public/model.js'
import { legal } from '../public/rules.js'
import assert from 'node:assert/strict'

export function top(rows) {
  return rows.slice().sort((a, b) => b.win - a.win || b.score - a.score || b.exact - a.exact)[0].action
}

// The information trees only learn during warmup. On resume, rebuilding them
// with identical seeds and restoring raw weighted sums reproduces the same run.
export function simulate(index, stage, { budget, block, warmup = 1024, prior, checkpoint }) {
  const { v, seed } = position(index, 43100000)
  const levels = v.calls.map(() => null)
  const actions =
    v.phase === 'call' ? Array.from({ length: v.size + 1 }, (_, i) => i) : legal(v.hand, v.trick)
  const salt = stage === 'confirmation' ? 0x2139412a : 0x28976f50
  if (prior) {
    assert.equal(prior.seed, seed)
    assert.equal(prior.budget, budget)
    assert.equal(prior.block, block)
    assert.equal(prior.warmup, warmup)
    assert(prior.trials % block === 0 && prior.trials <= budget)
    assert.deepEqual(
      prior.sums[0].map((r) => r.action),
      actions,
    )
  }
  const sums =
    prior?.sums ??
    [0, 1, 2].map(() => actions.map((action) => ({ action, win: 0, score: 0, exact: 0, mass: 0 })))
  let future
  const players = methods(v).map((fn, k) => {
    let rng = seeded(seed ^ salt)
    const s = search(v, () => rng(), fn)
    if (s.warmup) for (let t = 0; t < warmup; t++) s.warmup()
    const lookup = new Map(sums[k].map((r) => [r.action, r]))
    function observe(action, standing, w) {
      const r = lookup.get(action)
      const earned = standing[0] - v.scores[0]
      const bid = v.phase === 'call' ? action : v.calls[0]
      const own = standing[0] + future[0]
      let tied = 1
      for (let j = 1; j < standing.length; j++) {
        const rival = standing[j] + future[j]
        if (rival > own) {
          tied = 0
          break
        }
        if (rival === own) tied++
      }
      r.mass += w
      if (tied) r.win += w / tied
      r.score += earned * w
      if (earned === bid + 10) r.exact += w
    }
    return {
      reset: (key) => {
        rng = seeded(key)
      },
      add: () => s.add(future, false, undefined, observe),
    }
  })
  for (let start = prior?.trials ?? 0; start < budget; start += block) {
    const key = seed ^ salt ^ Math.imul(1 + start / block, 0x79395b71)
    for (const p of players) p.reset(key)
    const random = seeded(key ^ 0x7d1475a3)
    for (let j = 0; j < block && start + j < budget; j++) {
      future = futureScores(v.size, levels, random)
      for (const p of players) p.add()
    }
    if (start + block < budget)
      checkpoint?.({ seed, budget, block, warmup, trials: start + block, sums })
  }
  const approaches = sums.map((group) =>
    group.map(({ action, win, score, exact, mass }) => {
      assert(mass > 0 && Number.isFinite(mass))
      return { action, win: win / mass, score: score / mass, exact: exact / mass }
    }),
  )
  const picks = approaches.map(top)
  return {
    seed,
    budget,
    approaches,
    picks,
    disagree: new Set(picks).size > 1,
    seats: levels.length,
    size: v.size,
    bid: v.phase === 'call',
  }
}

export function evaluate(index, stage) {
  const deep = stage === 'confirmation'
  const r = simulate(index, stage, {
    budget: deep ? config.confirmation : config.block,
    block: config.block,
    prior: load(stage, index),
    checkpoint: (part) => save(stage, index, part),
  })
  if (deep) {
    const initial = load('screen', index)
    assert(initial.complete && initial.disagree && initial.seed === r.seed)
    return r
  }
  const { g, v, seed } = position(index, 43100000)
  const replays = 2048
  return {
    ...r,
    replays,
    referenceRows: reference(
      g,
      v,
      r.approaches[0].map((r) => r.action),
      seed,
      replays,
    ),
  }
}
