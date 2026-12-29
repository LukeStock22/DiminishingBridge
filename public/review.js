import impact from './bonus-impact.js'
import { forecastSearch } from './forecast.js'
import { futureScores, seeded } from './model.js'
import { laterSizes } from './rules.js'
import { outcome } from './why.js'

// A square root partially compensates for early-round dilution without
// grading a small chance difference as if it decided the final round.
// `remaining` counts this round too.
export function blunderLimit(count, remaining, order = 'down') {
  const gain = (order === 'down' ? impact.gains : impact.orders[order])[count]?.[remaining]
  return gain ? 0.1 * Math.min(1, Math.sqrt(gain / impact.gains[count][1])) : 0.1
}

// What extra animations show for a choice, if anything. Points alone are not enough, because the
// best move for winning often gives some up. Finding the only good move counts as great when there
// were at least three to pick from.
function reactionFor(name, points, stats, action, limit) {
  if (name === 'Blunder') return 'blunder'
  if (name === 'Mistake' || (name === 'Inaccuracy' && points >= 1)) return 'mistake'
  const { first, gap, margin } = stats.winGap ?? {}
  return name === 'Top choice' && stats.rows.length > 2 && first === action && gap >= limit && gap > margin ? 'great' : null
}

// `view` is the position before the choice. With it, the grade can also say what each choice led to.
export function grade(stats, action, view) {
  const limit = blunderLimit(stats.seatCount, stats.remaining ?? stats.roundSize, stats.order)
  const played = stats.rows.find((r) => r.action === action)
  const best = stats.rows[0]
  const gap = stats.playedGap?.gap ?? 0
  const margin = stats.playedGap?.margin ?? 0
  const explain = (row) => outcome(row, view.phase === 'call' ? row.action : view.calls[view.me], view.me)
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
    reaction: reactionFor(grade, points, stats, action, limit),
    limit,
    gap,
    margin,
    points,
    win: played.forecast?.win ?? played.win,
    exact: played.exact,
    best: best.action,
    trials: stats.trials,
    ...(view && stats.rows.length > 1 ? {
      choices: [...stats.rows].sort((a, b) => b.win - a.win).map((r) => ({ action: r.action, win: r.win })),
      why: { played: explain(played), best: explain(best) },
    } : {}),
  }
}

// Score only from the information available before each decision. Future
// outcomes are shared across alternatives, never read from the actual game.
export function reviewer() {
  const pools = new Map()
  return ({ before, action }) => {
    const { known, ...view } = before
    const levels = view.calls.map(() => null)
    // The same later rounds are used for every decision with the same rounds left, in any order.
    const later = laterSizes(view)
    const key = later.join() + '-' + levels.length
    if (!pools.has(key)) pools.set(key, { pool: [], rng: seeded(4928347) })
    const { pool, rng } = pools.get(key)
    const search = forecastSearch(view, levels, seeded(858193))
    if (search.warmup) for (let i = 0; i < 1024; i++) search.warmup()
    let n = 0
    function score(limit) {
      while (n < limit) {
        pool[n] ??= futureScores(later, levels, rng)
        search.add(pool[n++])
        if (search.finished) break
      }
      return grade(search.results(action), action, view)
    }
    const first = score(256)
    return first.gap >= Math.min(0.025, first.limit * 0.4) && !search.finished ? score(1024) : first
  }
}
