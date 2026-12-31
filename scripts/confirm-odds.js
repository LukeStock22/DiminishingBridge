import assert from 'node:assert/strict'
import { readFileSync, mkdirSync, writeFileSync, renameSync } from 'node:fs'
import { resolve } from 'node:path'
import { Game } from '../game.js'
import { legal } from '../public/rules.js'
import { botMove, seeded } from '../public/model.js'
import { actor } from './observed-tasks.js'
import { network, brier, loss } from './observed-net.js'
import { forecasts } from './next-studies.js'
const frozen = JSON.parse(
  readFileSync(new URL('../research/next-v1/forecasts-weights.json', import.meta.url)),
)
const actors = ['Medium', 'Learned', 'Hard', 'NoisyHard']
const rivals = ['mirror', 'mixed', 'varied']
const pick = (list, rng) => list[Math.floor(rng() * list.length)]
export function decide(v, level, rng) {
  const n = v.calls.length
  if (level === 'Learned') return actor(v, Array(n).fill(level), rng)
  if (level === 'NoisyHard' || level === 'NoisyMedium') {
    if (rng() < 0.3) {
      if (v.phase === 'play') return pick(legal(v.hand, v.trick), rng)
      const bid = botMove(v, Array(n).fill('Medium'), rng)
      return pick(
        [bid - 1, bid + 1].filter((c) => c >= 0 && c <= v.size),
        rng,
      )
    }
    level = level.slice(5)
  }
  return botMove(v, Array(n).fill(level), rng)
}

// Keep deal, roster, policy and search random streams separate.
export function replay(n, seed, levels, visit, bidOverride, policy = decide) {
  const g = new Game(n, seeded(seed))
  while (g.phase !== 'over') {
    if (g.phase === 'trick') {
      g.collect()
      continue
    }
    if (g.phase === 'round') {
      g.random = seeded(seed + Math.imul(g.results.length, 971789))
      g.nextRound()
      continue
    }
    const call = g.phase === 'call',
      seat = call ? g.calls.indexOf(null) : g.turn,
      id = g.active[seat]
    const v = g.view(seat)
    const rng = seeded(
      seed ^
        Math.imul(816931, id + 1) ^
        Math.imul(275131, v.round) ^
        Math.imul(912193, call ? 0 : v.won.reduce((s, t) => s + t, 1)),
    )
    let a = policy(v, levels[id], rng)
    if (call && bidOverride && g.results.length < g.rounds) a = bidOverride(v, a)
    if (v.size > 1) visit?.(v, a)
    if (call) g.call(seat, a)
    else g.play(seat, a)
  }
  return g
}
export function schedule(i) {
  // Three regular sizes plus three six-seat games per block.
  const slot = i % 6,
    n = Math.min(6, 3 + slot),
    block = Math.floor(i / 6)
  const cell = block + (slot > 3 ? (slot - 3) * 8 : 0)
  return {
    n,
    call: cell % 2 === 0,
    level: actors[Math.floor(cell / 2) % 4],
    population: rivals[Math.floor(cell / 8) % 3],
  }
}
export function calibration(row, name, p, y) {
  for (let j = 0; j < 10; j++) row[name + 'Bin' + j] = 0
  p.forEach(
    (q, i) => (row[name + 'Bin' + Math.min(9, Math.floor(q * 10))] += (q - +(i === y)) / p.length),
  )
}
// Remove only the role flag, retaining all public and personal forecast evidence.
export function corrected(xs, base, mask = false) {
  const input = mask ? xs.map((x) => x.map((a, k) => (k === 5 ? 0 : a))) : xs
  return network(
    frozen,
    'joint',
    xs.length,
    'heads',
    24,
  )(
    input,
    base.map((p) => Math.log(Math.max(1e-6, p))),
  )
}
export function oddsStudy(shard, trials = 100000, archive) {
  const settings = (i) => schedule(i + 960 * shard)
  return {
    seats: (i) => settings(i).n,
    step(_, n, seed, rate, i) {
      const { call, level, population } = settings(i)
      const rng = seeded(seed ^ 722321),
        me = Math.floor(rng() * n)
      const size = 2 + Math.floor(rng() * (Math.floor(52 / n) - 1)),
        turn = call ? 0 : Math.floor(rng() * (size - 1))
      const pool =
        population === 'mixed' ? actors : ['Easy', 'Medium', 'Bold', 'Cautious', 'Hard', 'NoisyHard']
      const levels = Array.from({ length: n }, () => (population === 'mirror' ? level : pick(pool, rng)))
      levels[me] = level
      let view, action
      const g = replay(n, seed, levels, (v, a) => {
        if (
          v.me === me &&
          v.size === size &&
          v.played.length === turn * n &&
          (v.phase === 'call') === call
        ) {
          view = v
          action = a
        }
      })
      assert(view && !view.known)
      const y = g.finalists[0],
        bins = {}
      let capture
      const row = forecasts(frozen, view, action, seed, trials, y, 0, false, (p, other, xs, base) => {
        if (other) {
          calibration(bins, 'live', p, y)
          calibration(bins, 'fixed', other, y)
        } else {
          calibration(bins, 'joint', p, y)
          // The first 24 positions per shard predate this secondary control.
          if (i >= 24) {
            const masked = corrected(xs, base, true)
            calibration(bins, 'masked', masked, y)
            bins.maskedDelta = brier(masked, y) - brier(base, y)
            bins.maskedLossDelta = loss(masked, y) - loss(base, y)
            bins.maskedActorDelta = (masked[me] - +(me === y)) ** 2 - (base[me] - +(me === y)) ** 2
            bins.maskedVsJoint = brier(masked, y) - brier(p, y)
            capture = { xs, base, masked, joint: p }
          }
        }
      })
      const strata = [level, population, call ? 'bid' : 'play']
      if (n === 6) strata.push(...strata.map((k) => 'six-' + k))
      if (archive && capture) {
        const folder = resolve(archive, 'features', String(shard))
        mkdirSync(folder, { recursive: true })
        const file = resolve(folder, i + '.json'),
          tmp = file + '.' + process.pid + '.tmp'
        writeFileSync(tmp, JSON.stringify({ shard, i, seed, trials, me, strata, ...capture, y }), {
          flush: true,
        })
        renameSync(tmp, file)
      }
      return { ...row, ...bins, strata }
    },
  }
}
