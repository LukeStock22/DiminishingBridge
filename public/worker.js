import { createSearch, futureScores, seeded } from './model.js'

let poolKey, pool, rng, timer, extend
self.onmessage = ({ data: { view, levels, id, open, deeper } }) => {
  if (deeper) return extend?.(id)
  extend = null
  clearTimeout(timer)
  if (!view) return
  if (!open) delete view.known
  const key = [view.size, ...levels].join()
  if (key !== poolKey) {
    pool = []
    poolKey = key
    rng = seeded(4928347)
  }
  const search = createSearch(view, levels, seeded(858193))
  const waiting = view.phase === 'play' && view.me !== view.turn
  let limit = search.finished ? 1 : waiting ? 2048 : 100000
  // Retain only the standard future pool. Extra trials use a separate,
  // repeatable stream and are discarded immediately after accumulation.
  const extra = seeded(7384912)
  let n = 0,
    next = 48
  function refine() {
    // Yield frequently so changing the position or hiding the coach cancels work.
    const deadline = performance.now() + 40
    do {
      const future =
        n < 100000
          ? (pool[n] ??= futureScores(view.size, levels, rng))
          : futureScores(view.size, levels, extra)
      search.add(future)
      n++
    } while (n < limit && n < next && performance.now() < deadline)
    if (n >= next || n === limit) {
      self.postMessage({ id, ...search.results(), done: n === limit, limit })
      next = Math.min(limit, n * 2, n + 25000)
    }
    if (n < limit) timer = setTimeout(refine, 0)
  }
  if (limit === 100000)
    extend = (request) => {
      if (request !== id || limit !== 100000) return
      limit = 500000
      if (n === 100000) {
        next = n + 25000
        refine()
      }
    }
  refine()
}
