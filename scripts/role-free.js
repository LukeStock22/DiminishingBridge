import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { network, brier, loss } from './observed-net.js'
import { seeded } from '../public/model.js'
import { replay, calibration, decide } from './confirm-odds.js'
import { bids } from './confirm-training.js'
import { forecasts } from './next-studies.js'
import { cardInputs } from '../public/card-policy.js'
import { bidOptions } from '../public/cpu-bidding.js'
import { evaluate, width } from '../public/features.js'
import { legal, rank, beats, winner, suit } from '../public/rules.js'
import { ctx } from './observed-tasks.js'
import { actionGroup } from './connected-actions.js'
import champion from '../public/play-weights.js'

const frozen = JSON.parse(
  readFileSync(new URL('../research/next-v1/forecasts-weights.json', import.meta.url)),
)
export function roleFree(net, xs, base, rate = 0, y) {
  const inputs = xs.map((x) => x.filter((_, j) => j !== 5))
  return network(
    net,
    'clean',
    xs.length,
    'heads',
    23,
  )(
    inputs,
    base.map((p) => Math.log(Math.max(1e-6, p))),
    rate * 0.25,
    y,
  )
}
export const count = 5616
export function train(root) {
  const rows = []
  for (let s = 0; s < 6; s++)
    for (let i = 24; i < 960; i++) {
      const r = JSON.parse(readFileSync(root + '/features/' + s + '/' + i + '.json'))
      assert(r.shard === s && r.i === i && r.trials === 100000 && r.xs.length === r.base.length)
      rows.push(r)
    }
  const rng = seeded(265818)
  const shuffled = []
  for (let epoch = 0; epoch < 4; epoch++) {
    for (let i = rows.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1))
      ;[rows[i], rows[j]] = [rows[j], rows[i]]
    }
    shuffled.push(...rows)
  }
  return {
    seats: (i) => shuffled[i].base.length,
    step(net, n, seed, rate, i) {
      const { xs, base, y } = shuffled[i]
      roleFree(net, xs, base, rate, y)
      return {}
    },
  }
}
export const points = {
  seats: () => 2,
  step: (net, n, seed, rate, i) => bids(net, n, seed, rate, i, true, 0, true),
}
export const styles = ['RunnerUp', 'Drift', 'Aggressive']
export function varied(v, level, rng) {
  if (!styles.includes(level)) return decide(v, level, rng)
  const call = v.phase === 'call'
  if (level === 'RunnerUp' && rng() < 0.3) {
    if (call) return bidOptions(v.hand, v.calls.length).sort((a, b) => b.score - a.score)[1].call
    const choices = legal(v.hand, v.trick),
      set = new Set(choices),
      gone = new Set(v.played.map((p) => p.card))
    const encode = cardInputs(v.hand, v.trick, ctx(v), champion.inputs)
    const h = new Float64Array(champion.width ?? width)
    const ranked = choices
      .map((c) => ({ c, score: evaluate(champion.weights, encode(c), h) }))
      .sort((a, b) => b.score - a.score || a.c - b.c)
    const group = (c) => actionGroup(c, set, gone)
    return ranked.find((o) => group(o.c) !== group(ranked[0].c))?.c ?? ranked[0].c
  }
  if (level === 'Drift')
    return decide(v, v.size > Math.floor(26 / v.calls.length) ? 'Bold' : 'Cautious', rng)
  if (level === 'Aggressive' && !call && rng() < 0.35) {
    const options = legal(v.hand, v.trick).filter(
      (c) => !v.trick.length || beats(c, winner(v.trick).card),
    )
    if (options.length) return options.sort((a, b) => rank(b) - rank(a) || suit(b) - suit(a))[0]
  }
  return decide(v, call ? 'Medium' : 'Learned', rng)
}
const levels = ['Medium', 'Learned', 'Hard', 'NoisyHard']
export function scenario(i) {
  const n = 3 + (i % 4),
    call = Math.floor(i / 4) % 2 === 0,
    group = Math.floor(i / 8) % 3
  const pool = group === 2 ? styles : levels
  return { n, call, group, level: pool[Math.floor(i / 24) % pool.length] }
}
export function forecastStudy(net, offset, budget = 100000) {
  return {
    seats: (i) => scenario(offset + i).n,
    step(_, n, seed, rate, i) {
      const { call, group, level } = scenario(offset + i)
      const rng = seeded(seed ^ 77913),
        me = Math.floor(rng() * n),
        size = 2 + Math.floor(rng() * (Math.floor(52 / n) - 1)),
        turn = call ? 0 : Math.floor(rng() * (size - 1))
      const pool = group === 2 ? [...styles, ...levels] : levels
      const roster = Array.from({ length: n }, () =>
        group === 0 ? level : pool[Math.floor(rng() * pool.length)],
      )
      roster[me] = level
      let v, a
      const g = replay(
        n,
        seed,
        roster,
        (view, act) => {
          if (
            view.me === me &&
            view.size === size &&
            view.played.length === turn * n &&
            (view.phase === 'call') === call
          ) {
            v = view
            a = act
          }
        },
        null,
        varied,
      )
      const y = g.finalists[0],
        hit = +(me === y),
        population = ['mirror', 'mixed', 'stress'][group]
      const row = {
        strata: [population, level, call ? 'bid' : 'play', population + '-' + level],
        actual: hit,
      }
      forecasts(frozen, v, a, seed, budget, y, 0, false, (_, other, xs, base) => {
        if (other) return
        const p = roleFree(net, xs, base)
        calibration(row, 'base', base, y)
        calibration(row, 'clean', p, y)
        Object.assign(row, {
          base: brier(base, y),
          delta: brier(p, y) - brier(base, y),
          logDelta: loss(p, y) - loss(base, y),
          actorDelta: (p[me] - hit) ** 2 - (base[me] - hit) ** 2,
          bias: base[me] - hit,
          cleanBias: p[me] - hit,
        })
      })
      assert(Number.isFinite(row.delta))
      return row
    },
  }
}
