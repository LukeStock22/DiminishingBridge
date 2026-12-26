import impact from './bonus-impact.js'
import { forecastSearch } from './forecast.js'
import { futureScores, seeded } from './model.js'

// A square root partially compensates for early-round dilution without
// grading a small chance difference as if it decided the final round.
export function blunderLimit(count, size) {
  const gains = impact.gains[count]
  if (!gains?.[size]) return 0.1
  return 0.1 * Math.min(1, Math.sqrt(gains[size] / gains[1]))
}

export function grade(stats, action) {
  const limit = blunderLimit(stats.seatCount, stats.roundSize)
  const played = stats.rows.find((r) => r.action === action)
  const best = stats.rows[0]
  const gap = stats.playedGap?.gap ?? 0
  const margin = stats.playedGap?.margin ?? 0
  const points = Math.max(...stats.rows.map((r) => r.score)) - played.score
  const grade =
    stats.rows.length === 1
      ? 'Forced'
      : gap === 0
        ? 'Top choice'
        : gap <= margin
          ? 'Close'
          : gap >= limit
            ? 'Blunder'
            : gap >= 0.4 * limit
              ? 'Mistake'
              : 'Inaccuracy'
  return {
    grade,
    limit,
    gap,
    margin,
    points,
    win: played.forecast?.win ?? played.win,
    exact: played.exact,
    best: best.action,
    trials: stats.trials,
  }
}

// Score only from the information available before each decision. Future
// outcomes are shared across alternatives, never read from the actual game.
export function reviewer() {
  let key, pool, rng
  return ({ before, action }) => {
    const { known, ...view } = before
    const levels = view.calls.map(() => null)
    const next = view.size + '-' + levels.length
    if (next !== key) {
      key = next
      pool = []
      rng = seeded(4928347)
    }
    const search = forecastSearch(view, levels, seeded(858193))
    if (search.warmup) for (let i = 0; i < 1024; i++) search.warmup()
    let n = 0
    function score(limit) {
      while (n < limit) {
        pool[n] ??= futureScores(view.size, levels, rng)
        search.add(pool[n++])
        if (search.finished) break
      }
      return grade(search.results(action), action)
    }
    const first = score(256)
    return first.gap >= Math.min(0.025, first.limit * 0.4) && !search.finished ? score(1024) : first
  }
}
