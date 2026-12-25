import { readFileSync } from 'node:fs'
import { share } from '../public/dynamic-share.js'
import weights from '../public/dynamic-weights.js'
import v2 from '../public/value-v2.js'
import { mixedChance, displayShares } from './table-evidence.js'
import { rank, forecast } from './value-search.js'
const counts = JSON.parse(readFileSync(new URL('../research/table-counts.json', import.meta.url)))

// Experiment only. The move is selected before applying any display correction.
export function dynamicRecommendation(view, trials, seed) {
  const rows = forecast(view, trials, seed, false, undefined, [], v2, true)
  const action = rank(rows, view.me, 'value')
  const p = mixedChance(view.profiles, counts)
  const choices = rows.map(({ action, equity, value }) => {
    const alpha =
      view.size === 1
        ? 0
        : share(
            { equity, second: value, size: view.size, p, bid: view.phase === 'call', trials },
            weights,
          )
    return { action, alpha, simulation: equity, value, display: displayShares(equity, value, alpha) }
  })
  return { action, choices }
}
