import { createSearch, futureScores, seeded } from './model.js'

export function grade(stats, action) {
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
          : gap >= 0.1
            ? 'Blunder'
            : gap >= 0.04
              ? 'Mistake'
              : 'Inaccuracy'
  return {
    grade,
    gap,
    margin,
    points,
    win: played.win,
    exact: played.exact,
    best: best.action,
    trials: stats.trials,
  }
}

// Score only from the information available before each decision. Future
// outcomes are shared across alternatives, never read from the actual game.
export function reviewer() {
  let key, pool, rng
  return ({ before, action }, roster) => {
    const { known, ...view } = before
    const levels = view.active.map((i) => roster[i])
    const next = JSON.stringify([
      levels,
      view.size,
      view.profiles?.map((p, i) => (levels[i] ? null : p)),
    ])
    if (next !== key) {
      key = next
      pool = []
      rng = seeded(4928347)
    }
    const search = createSearch(view, levels, seeded(858193))
    if (search.warmup) for (let i = 0; i < 1024; i++) search.warmup()
    let n = 0
    function score(limit) {
      while (n < limit) {
        pool[n] ??= futureScores(view.size, levels, rng, view.profiles)
        search.add(pool[n++])
        if (search.finished) break
      }
      return grade(search.results(action), action)
    }
    const first = score(256)
    return first.gap >= 0.025 && !search.finished ? score(1024) : first
  }
}
