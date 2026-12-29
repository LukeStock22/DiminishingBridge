import { forecastSearch } from './forecast.js'
import { futureScores, seeded } from './model.js'
import { laterSizes } from './rules.js'

// Both perspectives retain their full accumulators and RNG state. Discard
// them on a position change, and only spend CPU on the visible perspective.
let position, poolKey, pool, rng, timer, active, id
const jobs = new Map()

function publish(job) {
  if (job.n)
    self.postMessage({
      id,
      ...job.search.results(job.played),
      limit: job.limit,
      done: job.n === job.limit,
    })
}

function refine() {
  const job = active
  const { later, levels, search } = job
  const deadline = performance.now() + 40
  while (job.warm > 0 && performance.now() < deadline) {
    search.warmup()
    job.warm--
  }
  if (!job.warm) {
    while (job.n < job.next && job.n < job.limit && performance.now() < deadline) {
      const n = job.n++
      const future =
        n < 100000
          ? (pool[n] ??= futureScores(later, levels, rng))
          : futureScores(later, levels, job.extra)
      search.add(future)
    }
    if (job.n >= job.next || job.n === job.limit) {
      publish(job)
      job.next = Math.min(job.n * 2, job.n + 25000)
    }
  }
  if (job.n < job.limit) timer = setTimeout(refine, 0)
}

self.onmessage = ({ data }) => {
  if (data.deeper) {
    if (data.id !== id || active?.limit !== 100000) return
    active.limit = 500000
    if (active.n === 100000) refine()
    return
  }
  clearTimeout(timer)
  id = data.id
  active = null
  const { view, open } = data
  if (data.pause) return
  if (!view) {
    jobs.clear()
    return
  }
  const levels = view.calls.map(() => null)
  const later = laterSizes(view)
  const key = later.join() + '-' + levels.length
  if (key !== poolKey) {
    pool = []
    poolKey = key
    rng = seeded(4928347)
  }
  const signature = JSON.stringify([
    key,
    view.size,
    view.round,
    view.me,
    view.turn,
    view.phase,
    view.hand,
    view.trick,
    view.played,
    view.scores,
    view.won,
    view.calls,
    view.active,
    view.profiles,
    data.played,
  ])
  if (signature !== position) {
    jobs.clear()
    position = signature
  }
  if (!open) delete view.known
  const scope = open ? JSON.stringify(view.known) : 'personal'
  active = jobs.get(scope)
  if (!active) {
    const search = forecastSearch(view, levels, seeded(858193))
    const waiting = view.phase === 'play' && view.me !== view.turn
    active = {
      later,
      levels,
      search,
      played: data.played,
      warm: search.warmup ? 1024 : 0,
      n: 0,
      next: 48,
      limit: search.finished ? 1 : waiting ? 2048 : 100000,
      extra: seeded(7384912),
    }
    jobs.set(scope, active)
  } else publish(active)
  if (active.n < active.limit) refine()
}
