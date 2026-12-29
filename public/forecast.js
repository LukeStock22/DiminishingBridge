import { createSearch } from './model.js'
import { laterSizes } from './rules.js'
import { equity } from './game-value.js'
import { share } from './dynamic-share.js'
import weights from './dynamic-weights.js'
import model from './value-v2.js'
import counts from './table-counts.js'
import { mixedChance, displayShares } from './table-evidence.js'

// Only the display layer receives the blend. Paired margins, grades and CPU
// decisions still compare simulated wins on identical deals.
export function forecastSearch(view, levels, random) {
  return withForecast(view, levels, createSearch(view, levels, random))
}

export function withForecast(view, levels, search) {
  const { profiles, me } = view
  const n = levels.length
  const later = laterSizes(view).length
  const total = view.sizes?.length ?? Math.floor(52 / n)
  if (view.known || !later || n < 3 || n > 6 || profiles?.length !== n) return search
  const p = mixedChance(profiles, counts)
  const cache = new Map()
  const totals = new Map()
  function observe(action, standing, weight) {
    const key = standing.join(',')
    let value = cache.get(key)
    if (!value) {
      value = equity(standing, profiles, later, model.weights)
      if (cache.size >= 8192) cache.clear()
      cache.set(key, value)
    }
    if (!totals.has(action)) totals.set(action, { sum: new Float64Array(n), mass: 0 })
    const entry = totals.get(action)
    entry.mass += weight
    for (let i = 0; i < n; i++) entry.sum[i] += weight * value[i]
  }
  return {
    ...search,
    add(future, _train, onTrial) {
      search.add(future, false, onTrial, observe)
    },
    results(played) {
      const result = search.results(played)
      for (const row of result.rows) {
        const { sum, mass } = totals.get(row.action)
        const second = Array.from(sum, (x) => x / mass)
        const alpha = share(
          { equity: row.equity, second, bid: view.phase === 'call', p, later, total, trials: result.trials },
          weights,
        )
        const odds = displayShares(row.equity, second, alpha)
        row.forecast = { win: odds[me], equity: odds, alpha, value: second[me] }
      }
      return result
    },
  }
}
