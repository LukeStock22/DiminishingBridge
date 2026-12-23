import { analyze, futureScores, seeded } from './model.js'

let poolKey, pool, rng
self.onmessage = ({ data: { view, levels, id, open } }) => {
  if (!open) delete view.known
  const key = [view.size, ...levels].join()
  if (key !== poolKey) {
    pool = []
    poolKey = key
    rng = seeded(4928347)
  }
  const trials = view.size > 16 ? 240 : view.size > 8 ? 560 : 1200
  for (const n of [48, trials]) {
    while (pool.length < n) pool.push(futureScores(view.size, levels, rng))
    const rows = analyze(view, levels, n, seeded(858193), pool)
    self.postMessage({ id, rows, trials: n, done: n === trials })
  }
}
