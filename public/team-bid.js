import { forecastSearch } from './forecast.js'
import { seeded } from './model.js'
import { unclaimed } from './team.js'

// Extra animations for a bid in a collaborative game. Nobody plays to win alone there, so the only
// question is how likely the bid was to come true, compared with the best one still allowed.
export function teamBidReaction({ before, action }, trials = 384) {
  const { known, ...view } = before
  const most = unclaimed(view)
  // The simulation expects bids it cannot see yet, as in a normal game.
  const search = forecastSearch({ ...view, calls: view.calls.map(() => null), called: view.calls.map(() => false), scores: view.scores.map(() => 0), sizes: undefined, rounds: 1, round: 1 },
    view.calls.map(() => null), seeded(858193))
  for (let i = 0; i < trials; i++) {
    search.add(view.calls.map(() => 0))
    if (search.finished) break
  }
  const rows = search.results(action).rows.filter((row) => row.action <= most).sort((a, b) => b.exact - a.exact)
  const [best, second] = rows
  const played = rows.find((row) => row.action === action)
  if (!played || rows.length < 2) return null
  // A safe zero is nothing to cheer.
  if (played === best) return rows.length > 2 && action > 1 && best.exact - second.exact >= 0.3 ? 'great' : null
  // Leaning toward what the rest of the table still has to cover is teamwork, not a mistake.
  const share = most / view.calls.filter((call) => call === null).length
  if (action < best.action ? action >= Math.floor(share) : action <= Math.ceil(share)) return null
  const gap = best.exact - played.exact
  if (gap >= 0.25 && played.exact <= best.exact * 0.3) return 'blunder'
  return gap >= 0.15 && played.exact <= best.exact * 0.6 ? 'mistake' : null
}
