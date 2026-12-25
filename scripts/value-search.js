// Isolated evaluation only. The live server never loads experimental weights.
import { readFileSync } from 'node:fs'
import bidder from '../public/weights.js'
import { adaptiveEvidence } from '../public/replay-evidence.js'
import { equity } from '../public/game-value.js'
import { seeded, createSearch, futureScores } from '../public/model.js'
import { adjust } from './check-joint.js'

import valueModel from '../public/value-weights.js'
import { displayShares } from './table-evidence.js'
import { legal } from '../public/rules.js'
const refresh = JSON.parse(readFileSync(new URL('../research/bid-refresh-250000.json', import.meta.url)))

export function forecast(
  view,
  trials,
  seed,
  experimental = false,
  action,
  pool = [],
  model = valueModel,
  production = false,
) {
  const seats = view.calls.map(() => null)
  const random = seeded(seed)
  const futures = production ? random : seeded(seed ^ 0x318509)
  const estimates = new Map()
  const original = bidder.weights
  try {
    if (experimental) bidder.weights = refresh.weights
    const search = createSearch(view, seats, random, action, experimental ? adaptiveEvidence : undefined)
    if (search.warmup) for (let i = 0; i < Math.min(512, trials); i++) search.warmup()
    for (let t = 0; t < trials; t++) {
      const extra = (pool[t] ??= futureScores(view.size, seats, futures))
      search.add(extra, false, (path) => {
        if (!estimates.has(path.action))
          estimates.set(path.action, { sum: 0, values: seats.map(() => 0) })
        const e = estimates.get(path.action)
        const standing = path.scores.map((s, i) => s - extra[i])
        const p = equity(standing, view.profiles, view.size - 1, model.weights)
        e.sum += path.weight
        p.forEach((v, i) => (e.values[i] += path.weight * v))
      })
      if (search.finished) break
    }
    return search.results().rows.map((row) => {
      const e = estimates.get(row.action)
      const value = e.values.map((v) => v / e.sum)
      const calibrated = adjust({ ...view, equity: row.equity })
      const blend = calibrated.map((v, i) => (v + value[i]) / 2)
      return { ...row, value, calibrated, blend }
    })
  } finally {
    bidder.weights = original
  }
}

export function rank(rows, me, key = 'blend') {
  return [...rows].sort((a, b) => b[key][me] - a[key][me] || b.score - a.score || b.exact - a.exact)[0]
    .action
}

// Keep forecasts for display independent of the experiment that ranks moves.
export function recommendation(rows, me, share = 0) {
  const action = rank(rows, me, 'value')
  const chosen = rows.find((row) => row.action === action)
  return {
    action,
    forecast: displayShares(chosen.equity, chosen.value, share),
    strategicEstimate: chosen.value,
  }
}

export function valueDecision(view, seed, pool, model = valueModel, budget) {
  const cards = view.phase === 'play' && legal(view.hand, view.trick)
  if (cards.length === 1) return cards[0]
  const trials = budget ?? (view.size > 16 ? 384 : view.size > 8 ? 1024 : 2048)
  return recommendation(forecast(view, trials, seed, false, undefined, pool, model, true), view.me)
    .action
}
