import { createSearch, futureScores, seeded } from './model.js'

let poolKey, pool, rng, timer
self.onmessage = ({ data: { view, levels, id, open } }) => {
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
  const limit = search.finished ? 1 : waiting ? 2048 : 100000
  let n = 0,
    next = 48
  function refine() {
    // Yield frequently so changing the position or hiding the coach cancels work.
    const deadline = performance.now() + 40
    do {
      if (!pool[n]) pool[n] = futureScores(view.size, levels, rng)
      search.add(pool[n++])
    } while (n < limit && n < next && performance.now() < deadline)
    if (n >= next || n === limit) {
      self.postMessage({ id, ...search.results(), done: n === limit })
      next = Math.min(limit, n * 2)
    }
    if (n < limit) timer = setTimeout(refine, 0)
  }
  refine()
}
